const AdmZip = require( 'adm-zip' );
const { execFileSync, spawnSync } = require( 'child_process' );
const { createHash } = require( 'crypto' );
const {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
} = require( 'fs' );
const packlist = require( 'npm-packlist' ).sync;
const { dirname, join, resolve } = require( 'path' );

const pkg = require( '../package.json' );

const rootDir = resolve( __dirname, '..' );
const zipPath = join( rootDir, `${ pkg.name }.zip` );
const args = process.argv.slice( 2 );
const zip = new AdmZip();

// Development-only entries in the plugin root. Everything else ships through
// "files" in package.json. What git ignores (node_modules, test output and the
// archive this script writes) is skipped as well, so it does not belong here.
const developmentOnly = [
	'.editorconfig',
	'.git',
	'.gitattributes',
	'.github',
	'.gitignore',
	'.vscode',
	'docs',
	'package-lock.json',
	'phpcs.xml.dist',
	'playground',
	'playwright.config.js',
	'README.md',
	'scripts',
	'tests',
];

const log = ( line = '' ) => {
	// eslint-disable-next-line no-console
	console.log( line );
};

const warn = ( line ) => {
	// eslint-disable-next-line no-console
	console.error( line );
};

const fail = ( message ) => {
	warn( `\n${ message }` );
	process.exit( 1 );
};

const git = ( gitArgs ) =>
	spawnSync( 'git', [ '-C', rootDir, ...gitArgs ], { encoding: 'utf8' } );

const getArgValue = ( flag ) => {
	const inlineArg = args.find( ( arg ) => arg.startsWith( `${ flag }=` ) );
	if ( inlineArg ) {
		return inlineArg.slice( flag.length + 1 );
	}

	const index = args.indexOf( flag );
	if ( index === -1 ) {
		return undefined;
	}

	return args[ index + 1 ];
};

const noRootFolder = args.includes( '--no-root-folder' );
const rootFolderArg = getArgValue( '--root-folder' );
const svnDirArg = getArgValue( '--svn-dir' );

let zipRootFolder = `${ pkg.name }/`;

if ( noRootFolder ) {
	zipRootFolder = '';
} else if ( typeof rootFolderArg === 'string' ) {
	zipRootFolder = `${ rootFolderArg.trim() }/`;
}

// The archive name carries no version, so a mismatch would go unnoticed.
// The check prints its own report; only its exit code matters here.
try {
	execFileSync(
		process.execPath,
		[ join( __dirname, 'check-version-sync.js' ) ],
		{ cwd: rootDir, stdio: 'inherit' }
	);
} catch {
	process.exit( 1 );
}

// npm-packlist skips a missing entry silently, which would ship an archive
// without its compiled assets when build/ has not been generated.
const missingEntries = pkg.files.filter(
	( entry ) => ! existsSync( join( rootDir, entry ) )
);

if ( missingEntries.length > 0 ) {
	fail(
		`Listed in "files" in package.json but missing: ${ missingEntries.join(
			', '
		) }. Run npm run build first, or use npm run release:zip.`
	);
}

const byPath = ( a, b ) => {
	const left = a.toLowerCase();
	const right = b.toLowerCase();

	if ( left === right ) {
		return 0;
	}

	return left < right ? -1 : 1;
};

const files = packlist( { path: rootDir } )
	.map( ( file ) => file.replaceAll( '\\', '/' ) )
	.filter( ( file ) => file.toLowerCase() !== 'readme.md' )
	.sort( byPath );

const shipped = [
	...new Set( files.map( ( file ) => file.split( '/' )[ 0 ] ) ),
];

const containsFiles = ( directory ) =>
	readdirSync( directory, { withFileTypes: true } ).some( ( entry ) =>
		entry.isDirectory()
			? containsFiles( join( directory, entry.name ) )
			: true
	);

// Nothing in the plugin root may go unclassified: a new entry is either part of
// the plugin, which "files" would otherwise drop silently, or a development
// file, and only a person knows which.
const candidates = readdirSync( rootDir ).filter(
	( entry ) =>
		! shipped.includes( entry ) && ! developmentOnly.includes( entry )
);

let ignored = [];

if ( candidates.length > 0 ) {
	// check-ignore exits 1 when none of the paths is ignored.
	const result = git( [ 'check-ignore', '--', ...candidates ] );

	if ( result.error || result.status > 1 ) {
		fail(
			'git check-ignore failed, so the plugin root cannot be classified. Run this inside the git repository.'
		);
	}

	ignored = result.stdout.split( /\r?\n/ ).filter( Boolean );
}

const unclassified = candidates.filter( ( entry ) => {
	if ( ignored.includes( entry ) ) {
		return false;
	}

	// Git does not track empty directories, and they carry nothing to ship.
	const path = join( rootDir, entry );
	return ! statSync( path ).isDirectory() || containsFiles( path );
} );

if ( unclassified.length > 0 ) {
	fail(
		`Unknown entries in the plugin root: ${ unclassified.join(
			', '
		) }. Ship each one through "files" in package.json or list it as development-only in scripts/plugin-zip.js.`
	);
}

const syncToSvnWorkingCopy = ( svnDir ) => {
	const svnRoot = resolve( svnDir );
	const trunkDir = join( svnRoot, 'trunk' );

	if ( ! existsSync( join( svnRoot, '.svn' ) ) ) {
		throw new Error( `SVN working copy metadata not found: ${ svnRoot }` );
	}

	if ( ! existsSync( trunkDir ) ) {
		throw new Error( `SVN trunk directory not found: ${ trunkDir }` );
	}

	readdirSync( trunkDir ).forEach( ( entry ) => {
		if ( '.svn' === entry ) {
			return;
		}

		rmSync( join( trunkDir, entry ), { force: true, recursive: true } );
	} );

	files.forEach( ( file ) => {
		const destination = join( trunkDir, file );
		mkdirSync( dirname( destination ), { recursive: true } );
		copyFileSync( join( rootDir, file ), destination );
	} );

	return trunkDir;
};

files.forEach( ( file ) => {
	const zipDirectory = dirname( file );
	zip.addLocalFile(
		join( rootDir, file ),
		zipRootFolder + ( zipDirectory !== '.' ? zipDirectory : '' )
	);
} );

zip.writeZip( zipPath );

const trunkDir = svnDirArg ? syncToSvnWorkingCopy( svnDirArg ) : null;

const formatBytes = ( bytes ) => bytes.toLocaleString( 'en-US' );
const sizes = files.map( ( file ) => statSync( join( rootDir, file ) ).size );
const totalBytes = sizes.reduce( ( sum, size ) => sum + size, 0 );
const sizeWidth = Math.max(
	...sizes.map( ( size ) => formatBytes( size ).length )
);
const sha256 = createHash( 'sha256' )
	.update( readFileSync( zipPath ) )
	.digest( 'hex' )
	.toUpperCase();

const head = git( [ 'rev-parse', '--short', 'HEAD' ] );
const commit = head.status === 0 ? head.stdout.trim() : 'unknown';

// Only shipped paths count: editing tests or docs does not change the archive.
const status = git( [ 'status', '--porcelain', '--', ...shipped ] );
const changes =
	status.status === 0 ? status.stdout.split( /\r?\n/ ).filter( Boolean ) : [];

log();
log( `${ pkg.name } ${ pkg.version }` );
files.forEach( ( file, index ) => {
	log(
		`${ formatBytes( sizes[ index ] ).padStart( sizeWidth ) }  ${ zipRootFolder }${ file }`
	);
} );
log();
log(
	`${ files.length } files, ${ formatBytes(
		totalBytes
	) } bytes packed into ${ formatBytes( statSync( zipPath ).size ) } bytes`
);
log( `SHA-256  ${ sha256 }` );
log( `Commit   ${ commit }` );

if ( changes.length > 0 ) {
	warn(
		`\nWarning: ${ changes.length } shipped path(s) differ from commit ${ commit }, so this archive does not match it:`
	);
	changes.forEach( ( line ) => warn( `  ${ line }` ) );
	warn( '' );
}

if ( trunkDir ) {
	log( `SVN      ${ trunkDir }` );
}

log( zipPath );
