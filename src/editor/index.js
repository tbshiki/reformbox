/**
 * ReformBox - Editor extensions.
 *
 * Adds ReformBox attributes and InspectorControls to supported core blocks.
 */

import { InspectorControls } from '@wordpress/block-editor';
import { createHigherOrderComponent } from '@wordpress/compose';
import {
	Button,
	PanelBody,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { addFilter } from '@wordpress/hooks';
import { __ } from '@wordpress/i18n';

import './editor.css';

const CONTAINER_BLOCKS = [ 'core/group' ];
const SELF_LIGHTBOX_BLOCKS = [ 'core/video', 'core/paragraph' ];
const CORE_IMAGE_BLOCK = 'core/image';
const REFORMBOX_MODE_SAME = 'same';
const REFORMBOX_MODE_SPLIT = 'split';
const REFORMBOX_SLOT_NONE = 'none';
const REFORMBOX_SLOT_PREVIEW = 'preview';
const REFORMBOX_SLOT_MODAL = 'modal';

function isReformBoxManagedBlock( blockName ) {
	return (
		CONTAINER_BLOCKS.includes( blockName ) ||
		SELF_LIGHTBOX_BLOCKS.includes( blockName )
	);
}

function flattenBlocks( blocks = [] ) {
	const result = [];
	for ( const block of blocks ) {
		result.push( block );
		if ( block?.innerBlocks?.length ) {
			result.push( ...flattenBlocks( block.innerBlocks ) );
		}
	}
	return result;
}

function getDuplicateReformBoxOwnerClientId( select, reformboxId ) {
	if ( ! reformboxId ) {
		return null;
	}

	const { getBlocks } = select( 'core/block-editor' );
	const matchingBlocks = flattenBlocks( getBlocks() ).filter(
		( block ) =>
			isReformBoxManagedBlock( block?.name ) &&
			!! block?.attributes?.reformboxEnabled &&
			sanitizeReformBoxId( block?.attributes?.reformboxId ) ===
				reformboxId
	);

	return matchingBlocks.length > 1
		? matchingBlocks[ 0 ]?.clientId || null
		: null;
}

function getGroupModeFromAttributes( attributes = {} ) {
	if ( attributes.reformboxMode === REFORMBOX_MODE_SPLIT ) {
		return REFORMBOX_MODE_SPLIT;
	}

	return REFORMBOX_MODE_SAME;
}

function getGroupSlotFromAttributes( attributes = {} ) {
	const slot = attributes.reformboxSlot;

	if ( slot === REFORMBOX_SLOT_PREVIEW || slot === REFORMBOX_SLOT_MODAL ) {
		return slot;
	}

	return REFORMBOX_SLOT_NONE;
}

// Styles that show only with text. Any other style can show without.
const PLAIN_STYLES = [
	'color',
	'elements',
	'layout',
	'position',
	'spacing',
	'typography',
];

/**
 * Whether a block shows nothing on the page.
 *
 * Mirrors is_blank_block() and is_plain_block() in PHP: only paragraphs and
 * Groups can be blank, if they have no text or media and no look of their own.
 *
 * @param {Object} block Block.
 * @return {boolean} Whether the block is blank.
 */
function isBlankBlock( block ) {
	const { name, attributes, innerBlocks } = block;
	const { metadata, style = {} } = attributes;

	// Hidden in the editor (WP 6.9+).
	if ( metadata?.blockVisibility === false ) {
		return true;
	}

	if (
		attributes.className ||
		attributes.backgroundColor ||
		attributes.gradient ||
		attributes.borderColor ||
		style.color?.background ||
		style.color?.gradient ||
		Object.keys( style ).some( ( key ) => ! PLAIN_STYLES.includes( key ) )
	) {
		return false;
	}

	if ( name === 'core/group' ) {
		return innerBlocks.every( isBlankBlock );
	}

	// The text of a paragraph with a binding comes from somewhere else.
	if ( name !== 'core/paragraph' || metadata?.bindings ) {
		return false;
	}

	const content = String( attributes.content ?? '' );

	return ! /[^\s\p{Cf}]/u.test( content.replace( /<br[^>]*>|&nbsp;/g, '' ) );
}

/**
 * Which slot of a split Group gets no content, if any.
 *
 * Mirrors render_split_slots() in PHP: a child Group without a slot
 * counts for both, a child that is not a Group counts as Preview, and a
 * blank child counts for neither. Without any other child, nothing is
 * missing yet: there is no lightbox on the page.
 *
 * @param {Object[]} innerBlocks Direct children of the split Group.
 * @return {?string} The missing slot, or null.
 */
function getMissingSplitSlot( innerBlocks ) {
	if ( innerBlocks.every( isBlankBlock ) ) {
		return null;
	}

	const slots = innerBlocks
		.filter( ( block ) => ! isBlankBlock( block ) )
		.map( ( { name, attributes } ) =>
			name === 'core/group'
				? getGroupSlotFromAttributes( attributes )
				: REFORMBOX_SLOT_PREVIEW
		);

	if ( slots.every( ( slot ) => slot === REFORMBOX_SLOT_PREVIEW ) ) {
		return REFORMBOX_SLOT_MODAL;
	}

	return slots.every( ( slot ) => slot === REFORMBOX_SLOT_MODAL )
		? REFORMBOX_SLOT_PREVIEW
		: null;
}

function findParentContainerInfo( select, clientId ) {
	const { getBlock, getBlockParents } = select( 'core/block-editor' );
	const parentClientIds = getBlockParents( clientId );
	const matchedParentClientId = parentClientIds.find( ( parentClientId ) => {
		const parentBlock = getBlock( parentClientId );

		return (
			!! parentBlock &&
			CONTAINER_BLOCKS.includes( parentBlock.name ) &&
			!! parentBlock.attributes?.reformboxEnabled
		);
	} );

	if ( ! matchedParentClientId ) {
		return null;
	}

	const matchedParentBlock = getBlock( matchedParentClientId );

	return {
		clientId: matchedParentClientId,
		mode: getGroupModeFromAttributes( matchedParentBlock?.attributes ),
	};
}

function findDirectParentClientId( select, clientId ) {
	const { getBlockRootClientId } = select( 'core/block-editor' );

	if ( typeof getBlockRootClientId !== 'function' ) {
		return null;
	}

	return getBlockRootClientId( clientId );
}

function sanitizeReformBoxId( value ) {
	return String( value || '' ).replace( /[^a-zA-Z0-9_-]/g, '' );
}

function generateId( seed = '' ) {
	const normalizedSeed = sanitizeReformBoxId( seed ).replace( /-/g, '' );

	if ( normalizedSeed ) {
		return `rb-${ normalizedSeed.slice( 0, 8 ) }`;
	}

	return `rb-${ Math.random().toString( 36 ).slice( 2, 10 ) }`;
}

function getImageLightboxAttributes( lightbox = {}, enabled ) {
	return {
		...lightbox,
		enabled,
	};
}

function getVideoPosterUrl( attributes = {} ) {
	return typeof attributes?.poster === 'string'
		? attributes.poster.trim()
		: '';
}

function hasVideoPoster( attributes = {} ) {
	return !! getVideoPosterUrl( attributes );
}

function addReformBoxAttributes( settings, name ) {
	const isContainer = CONTAINER_BLOCKS.includes( name );
	const isSelfLightbox = SELF_LIGHTBOX_BLOCKS.includes( name );

	if ( ! isContainer && ! isSelfLightbox ) {
		return settings;
	}

	const attrs = {};

	if ( isContainer || isSelfLightbox ) {
		attrs.reformboxEnabled = { type: 'boolean', default: false };
		attrs.reformboxId = { type: 'string', default: '' };
		attrs.reformboxOverlayClose = { type: 'boolean', default: true };
	}

	if ( isContainer ) {
		attrs.reformboxMode = {
			type: 'string',
			default: REFORMBOX_MODE_SAME,
		};
		attrs.reformboxSlot = {
			type: 'string',
			default: REFORMBOX_SLOT_NONE,
		};
	}

	return {
		...settings,
		attributes: {
			...settings.attributes,
			...attrs,
		},
	};
}

addFilter(
	'blocks.registerBlockType',
	'reformbox/attributes',
	addReformBoxAttributes
);

const withReformBoxControls = createHigherOrderComponent( ( BlockEdit ) => {
	return function ReformBoxControls( props ) {
		const { clientId, name, attributes, setAttributes } = props;
		const isContainer = CONTAINER_BLOCKS.includes( name );
		const isSelfLightbox = SELF_LIGHTBOX_BLOCKS.includes( name );
		const isCoreImage = name === CORE_IMAGE_BLOCK;
		const isVideoBlock = name === 'core/video';
		const isSupported = isContainer || isSelfLightbox || isCoreImage;
		const imageLightboxEnabled = !! attributes?.lightbox?.enabled;
		const videoHasPoster = isVideoBlock && hasVideoPoster( attributes );
		const videoRequiresPoster = isVideoBlock && ! videoHasPoster;
		const isLightboxEnabledBlock = isContainer || isSelfLightbox;
		const normalizedReformboxId = sanitizeReformBoxId(
			attributes?.reformboxId
		);
		const containerMode = getGroupModeFromAttributes( attributes );
		const containerSlot = getGroupSlotFromAttributes( attributes );
		const {
			selectBlock,
			updateBlockAttributes,
			__unstableMarkNextChangeAsNotPersistent,
		} = useDispatch( 'core/block-editor' );
		const parentContainerInfo = useSelect(
			( select ) => findParentContainerInfo( select, clientId ),
			[ clientId ]
		);
		const directParentClientId = useSelect(
			( select ) => findDirectParentClientId( select, clientId ),
			[ clientId ]
		);
		const isInheritedFromParentContainer = !! parentContainerInfo;
		const parentIsSplitContainer =
			parentContainerInfo?.mode === REFORMBOX_MODE_SPLIT;
		const isDirectChildOfParentContainer =
			!! parentContainerInfo?.clientId &&
			directParentClientId === parentContainerInfo.clientId;
		const showModeControl =
			isContainer &&
			!! attributes.reformboxEnabled &&
			! isInheritedFromParentContainer;
		const showSlotControl =
			isContainer &&
			isDirectChildOfParentContainer &&
			parentIsSplitContainer;
		const showSlotDirectChildNotice =
			isContainer &&
			isInheritedFromParentContainer &&
			parentIsSplitContainer &&
			! isDirectChildOfParentContainer;
		const missingSplitSlot = useSelect(
			( select ) => {
				if (
					! isContainer ||
					! attributes.reformboxEnabled ||
					containerMode !== REFORMBOX_MODE_SPLIT
				) {
					return null;
				}

				const { getBlock } = select( 'core/block-editor' );
				const currentBlock = getBlock( clientId );

				if ( ! currentBlock ) {
					return null;
				}

				return getMissingSplitSlot( currentBlock.innerBlocks );
			},
			[
				attributes.reformboxEnabled,
				clientId,
				containerMode,
				isContainer,
			]
		);
		const showSplitModalWarning =
			showModeControl && missingSplitSlot === REFORMBOX_SLOT_MODAL;
		const showSplitPreviewWarning =
			showModeControl && missingSplitSlot === REFORMBOX_SLOT_PREVIEW;
		const duplicateReformBoxOwnerClientId = useSelect(
			( select ) => {
				if (
					! isLightboxEnabledBlock ||
					! attributes.reformboxEnabled ||
					! normalizedReformboxId
				) {
					return null;
				}

				return getDuplicateReformBoxOwnerClientId(
					select,
					normalizedReformboxId
				);
			},
			[
				attributes.reformboxEnabled,
				isLightboxEnabledBlock,
				normalizedReformboxId,
			]
		);
		const hasDuplicateReformboxId =
			!! duplicateReformBoxOwnerClientId &&
			duplicateReformBoxOwnerClientId !== clientId;

		useEffect( () => {
			if (
				! isSupported ||
				! isLightboxEnabledBlock ||
				isInheritedFromParentContainer ||
				! attributes.reformboxEnabled
			) {
				return;
			}

			const nextReformboxId =
				hasDuplicateReformboxId || ! normalizedReformboxId
					? generateId( clientId )
					: normalizedReformboxId;

			if ( nextReformboxId !== attributes.reformboxId ) {
				/*
				 * Keep this out of the undo history. As its own step, undo
				 * would restore the old id, this effect would replace it again,
				 * and the step before it (duplicating the block, for example)
				 * could never be reached.
				 */
				if (
					typeof __unstableMarkNextChangeAsNotPersistent ===
					'function'
				) {
					__unstableMarkNextChangeAsNotPersistent();
				}
				/*
				 * Not setAttributes(): while several blocks are selected, it
				 * writes to all of them, and their effects would keep replacing
				 * each other's id.
				 */
				updateBlockAttributes( clientId, {
					reformboxId: nextReformboxId,
				} );
			}
		}, [
			__unstableMarkNextChangeAsNotPersistent,
			clientId,
			attributes.reformboxEnabled,
			attributes.reformboxId,
			hasDuplicateReformboxId,
			isInheritedFromParentContainer,
			isLightboxEnabledBlock,
			isSupported,
			normalizedReformboxId,
			updateBlockAttributes,
		] );

		/*
		 * A block inside an enabled Group, and a video without a poster, keep
		 * their own settings: nothing here rewrites them. The toggles below
		 * show what the front end does, and the PHP filters ignore the
		 * settings for as long as the parent is enabled or the poster is
		 * missing.
		 */

		if ( ! isSupported ) {
			return <BlockEdit { ...props } />;
		}

		const showEnableToggle = isLightboxEnabledBlock;
		const showImageLightboxToggle = isCoreImage;
		const initialOpen =
			isInheritedFromParentContainer ||
			showModeControl ||
			showSlotControl ||
			showSlotDirectChildNotice ||
			!! attributes.reformboxEnabled ||
			imageLightboxEnabled ||
			videoRequiresPoster;

		const handleEnableToggle = ( value ) => {
			/*
			 * Without an id: this writes to every selected block, and the
			 * effect above gives each block that needs one its own.
			 */
			setAttributes( { reformboxEnabled: value } );
		};

		const handleCoreImageLightboxToggle = ( value ) => {
			setAttributes( {
				lightbox: getImageLightboxAttributes(
					attributes.lightbox,
					value
				),
			} );
		};
		const handleContainerModeChange = ( value ) => {
			setAttributes( {
				reformboxMode:
					value === REFORMBOX_MODE_SPLIT
						? REFORMBOX_MODE_SPLIT
						: REFORMBOX_MODE_SAME,
			} );
		};
		const handleContainerSlotChange = ( value ) => {
			setAttributes( {
				reformboxSlot:
					value === REFORMBOX_SLOT_PREVIEW ||
					value === REFORMBOX_SLOT_MODAL ||
					value === REFORMBOX_SLOT_NONE
						? value
						: REFORMBOX_SLOT_NONE,
			} );
		};
		const handleSelectParentContainer = () => {
			if ( parentContainerInfo?.clientId ) {
				selectBlock( parentContainerInfo.clientId );
			}
		};
		const inheritedNoticeText = __(
			'ReformBox is enabled on the parent Group block. Settings here follow the parent.',
			'reformbox'
		);

		return (
			<>
				<BlockEdit { ...props } />
				<InspectorControls>
					<PanelBody
						title={ __( 'ReformBox', 'reformbox' ) }
						initialOpen={ initialOpen }
					>
						{ isInheritedFromParentContainer && (
							<p>
								{ inheritedNoticeText }{ ' ' }
								<Button
									variant="link"
									onClick={ handleSelectParentContainer }
								>
									{ __( 'Select parent block', 'reformbox' ) }
								</Button>
							</p>
						) }

						{ showEnableToggle && (
							<ToggleControl
								__nextHasNoMarginBottom
								label={
									isContainer
										? __(
												'Enable as Lightbox Container',
												'reformbox'
											)
										: __(
												'Enable Lightbox on Click',
												'reformbox'
											)
								}
								help={
									videoRequiresPoster
										? __(
												'Video lightbox requires a poster image. Add a poster in the Video block settings first.',
												'reformbox'
											)
										: undefined
								}
								checked={
									!! attributes.reformboxEnabled &&
									! isInheritedFromParentContainer &&
									! videoRequiresPoster
								}
								disabled={
									isInheritedFromParentContainer ||
									videoRequiresPoster
								}
								onChange={ handleEnableToggle }
							/>
						) }

						{ showImageLightboxToggle && (
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __(
									'Enable Core Image Lightbox',
									'reformbox'
								) }
								help={ __(
									'Uses the WordPress core lightbox output and behavior.',
									'reformbox'
								) }
								checked={
									imageLightboxEnabled &&
									! isInheritedFromParentContainer
								}
								disabled={ isInheritedFromParentContainer }
								onChange={ handleCoreImageLightboxToggle }
							/>
						) }

						{ showModeControl && (
							<SelectControl
								__nextHasNoMarginBottom
								label={ __( 'Display Mode', 'reformbox' ) }
								value={ containerMode }
								options={ [
									{
										label: __(
											'Same (preview and modal use the same content)',
											'reformbox'
										),
										value: REFORMBOX_MODE_SAME,
									},
									{
										label: __(
											'Split (separate preview and modal content)',
											'reformbox'
										),
										value: REFORMBOX_MODE_SPLIT,
									},
								] }
								onChange={ handleContainerModeChange }
							/>
						) }

						{ showSplitModalWarning && (
							<p className="reformbox-editor-warning">
								{ __(
									'No child Group with content is assigned to "Modal". Unassigned child Groups (None) and Preview content will be used in the modal.',
									'reformbox'
								) }
							</p>
						) }

						{ showSplitPreviewWarning && (
							<p className="reformbox-editor-warning">
								{ __(
									'There is nothing to show as the preview. The page will show only an "Open details" button that opens the modal.',
									'reformbox'
								) }
							</p>
						) }

						{ showSlotDirectChildNotice && (
							<p className="reformbox-editor-note">
								{ __(
									'Slot Type is available only on direct child Group blocks of the split parent.',
									'reformbox'
								) }
							</p>
						) }

						{ showSlotControl && (
							<SelectControl
								__nextHasNoMarginBottom
								label={ __( 'Slot Type', 'reformbox' ) }
								value={ containerSlot }
								options={ [
									{
										label: __( 'Preview', 'reformbox' ),
										value: REFORMBOX_SLOT_PREVIEW,
									},
									{
										label: __( 'Modal', 'reformbox' ),
										value: REFORMBOX_SLOT_MODAL,
									},
									{
										label: __(
											'Preview + Modal (Both)',
											'reformbox'
										),
										value: REFORMBOX_SLOT_NONE,
									},
								] }
								onChange={ handleContainerSlotChange }
							/>
						) }

						{ attributes.reformboxEnabled &&
							! videoRequiresPoster &&
							( isContainer || isSelfLightbox ) && (
								<>
									<ToggleControl
										__nextHasNoMarginBottom
										label={ __(
											'Close on Overlay Click',
											'reformbox'
										) }
										checked={
											attributes.reformboxOverlayClose
										}
										disabled={
											isInheritedFromParentContainer
										}
										onChange={ ( value ) =>
											setAttributes( {
												reformboxOverlayClose: value,
											} )
										}
									/>
								</>
							) }
					</PanelBody>
				</InspectorControls>
			</>
		);
	};
}, 'withReformBoxControls' );

addFilter(
	'editor.BlockEdit',
	'reformbox/inspector-controls',
	withReformBoxControls
);

const withReformBoxEditorClass = createHigherOrderComponent(
	( BlockListBlock ) => {
		return function ReformBoxEditorClass( props ) {
			const isGroupBlock = CONTAINER_BLOCKS.includes( props.name );
			const parentContainerInfo = useSelect(
				( select ) => {
					if ( ! isGroupBlock ) {
						return null;
					}

					return findParentContainerInfo( select, props.clientId );
				},
				[ isGroupBlock, props.clientId ]
			);
			const directParentClientId = useSelect(
				( select ) => {
					if ( ! isGroupBlock ) {
						return null;
					}

					return findDirectParentClientId( select, props.clientId );
				},
				[ isGroupBlock, props.clientId ]
			);

			if ( ! isGroupBlock ) {
				return <BlockListBlock { ...props } />;
			}

			const parentIsSplitContainer =
				parentContainerInfo?.mode === REFORMBOX_MODE_SPLIT;
			const isDirectChildOfParentContainer =
				!! parentContainerInfo?.clientId &&
				directParentClientId === parentContainerInfo.clientId;
			const blockMode = getGroupModeFromAttributes( props.attributes );
			const blockSlot = getGroupSlotFromAttributes( props.attributes );
			const classNames = [];

			// Inside another enabled Group, this one is not a lightbox.
			if ( props.attributes?.reformboxEnabled && ! parentContainerInfo ) {
				classNames.push( 'is-reformbox-container' );

				if ( blockMode === REFORMBOX_MODE_SPLIT ) {
					classNames.push( 'reformbox-mode-split' );
				}
			}

			if ( parentIsSplitContainer && isDirectChildOfParentContainer ) {
				if ( blockSlot === REFORMBOX_SLOT_PREVIEW ) {
					classNames.push( 'reformbox-slot-preview' );
				}

				if ( blockSlot === REFORMBOX_SLOT_MODAL ) {
					classNames.push( 'reformbox-slot-modal' );
				}

				if ( blockSlot === REFORMBOX_SLOT_NONE ) {
					classNames.push( 'reformbox-slot-none' );
				}
			}

			if ( classNames.length === 0 ) {
				return <BlockListBlock { ...props } />;
			}

			const mergedClassName = [ props.className, ...classNames ]
				.filter( Boolean )
				.join( ' ' );

			return (
				<BlockListBlock { ...props } className={ mergedClassName } />
			);
		};
	},
	'withReformBoxEditorClass'
);

addFilter(
	'editor.BlockListBlock',
	'reformbox/editor-class',
	withReformBoxEditorClass
);
