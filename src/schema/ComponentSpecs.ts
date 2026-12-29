/**
 * Component Specifications - Single source of truth for all component types
 * Used by: SchemaInterpreter, ComponentRegistry, ModuleValidator, CLI templates
 * @module schema/ComponentSpecs
 */

import type { ComponentSpec } from '../types';

/**
 * Complete specification map for built-in component types.
 * This is the canonical reference used by the registry, validator, and CLI.
 */
export const COMPONENT_SPECS: Record<string, ComponentSpec> = {
  // ---------------------------------------------------------------------------
  // Display Components
  // ---------------------------------------------------------------------------
  text: {
    type: 'text',
    category: 'display',
    description: 'Displays text content with optional expression binding',
    props: {
      value: {
        type: 'string',
        required: true,
        description: 'Text content or expression',
      },
      blocks:{type:'array',required:false,description:'Paragraphs, bullet or numbered items. Use literal spans with bold, italic and named screen links. Value is plain fallback text.'},
      numberOfLines: {
        type: 'number',
        required: false,
        description: 'Maximum number of visible lines',
      },
    },
    children: false,
    events: ['onPress'],
    dataBindable: true,
    styles: [
      'fontSize', 'fontWeight', 'fontStyle', 'color', 'textAlign',
      'textDecorationLine', 'lineHeight', 'letterSpacing',
      'padding', 'margin', 'marginTop', 'marginBottom',
      'backgroundColor', 'opacity', 'width', 'maxWidth', 'alignSelf',
    ],
  },

  image: {
    type: 'image',
    category: 'display',
    description: 'Displays an image from a URL or asset reference',
    props: {
      avatar: {type:'boolean',required:false,description:'Circular profile photo. Use the full name as alt text. Source is optional.'},
      avatarSize: {type:'number',required:false,description:'Avatar diameter from 32 to 120, default 48'},
      avatarFallback: {type:'string',required:false,enum:['icon','initials'],description:'Display a profile icon or initials when the photo is unavailable'},
      aspectRatio: {type:'string',required:false,description:'Width to height, e.g. 16:9. Leave height unset.'},
      fallbackSource: {type:'string',required:false,description:'Backup image URL or asset reference'},
      zoomable: {type:'boolean',required:false,description:'Open the full-screen viewer. Requires alt text instead of an onPress action.'},
      source: {
        type: 'string',
        required: false,
        description: 'Image URL or asset reference',
      },
      resizeMode: {
        type: 'string',
        required: false,
        defaultValue: 'cover',
        enum: ['cover', 'contain', 'stretch', 'center'],
        description: 'How the image should fit its container',
      },
      alt: {
        type: 'string',
        required: false,
        description: 'Accessibility description for the image',
      },
    },
    children: false,
    events: ['onPress', 'onLoad', 'onError'],
    dataBindable: true,
    styles: [
      'width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight',
      'borderRadius', 'margin', 'marginTop', 'marginBottom',
      'opacity', 'alignSelf', 'overflow',
    ],
  },

  divider: {
    type: 'divider',
    category: 'display',
    description: 'Horizontal divider line',
    props: {
      color: {
        type: 'string',
        required: false,
        defaultValue: '#E5E7EB',
        description: 'Divider color',
      },
      thickness: {
        type: 'number',
        required: false,
        defaultValue: 1,
        description: 'Divider thickness in pixels',
      },
    },
    children: false,
    events: [],
    dataBindable: false,
    styles: ['margin', 'marginTop', 'marginBottom', 'marginHorizontal', 'marginVertical', 'opacity'],
  },

  inline_banner: {
    type:'inline_banner',category:'display',description:'Persistent notice with optional GET retry',children:false,dataBindable:true,
    props: {
      value: {type:'string',required:true,description:'Persistent message or connection error'},
      tone: {type:'string',required:false,enum:['info','success','warning','error'],description:'Defaults to info, or error for a linked source'},
      dataSource: {type:'string',required:false,description:'Optional GET source. Show only on failure and retry until resolved'},
      retryLabel: {type:'string',required:false,description:'Retry button label'},
    }, events:[], styles:[],
  },
  badge: {
    type: 'badge',
    category: 'display',
    description: 'Interactive badge with icon, selectable filter, and active state',
    props: {
      value: {
        type: 'string',
        required: true,
        description: 'Badge text content',
      },
      color: {
        type: 'string',
        required: false,
        defaultValue: 'primary',
        description: 'Badge color theme or hex value',
      },
      variant: {
        type: 'string',
        required: false,
        defaultValue: 'filled',
        enum: ['filled', 'outlined'],
        description: 'Badge visual variant',
      },
      icon: {
        type: 'string',
        required: false,
        description: 'Icon name to display alongside text',
      },
      iconPosition: {
        type: 'string',
        required: false,
        defaultValue: 'left',
        enum: ['left', 'right'],
        description: 'Icon placement relative to text',
      },
      selectable: {
        type: 'boolean',
        required: false,
        description: 'Enable click-to-select filter behavior',
      },
      groupId: {
        type: 'string',
        required: false,
        description: 'State key for the selected value (e.g., $state.category)',
      },
      activeColor: {
        type: 'string',
        required: false,
        description: 'Color when badge is selected/active',
      },
      activeVariant: {
        type: 'string',
        required: false,
        enum: ['filled', 'outlined'],
        description: 'Visual variant when badge is selected/active',
      },
    },
    children: false,
    events: ['onPress'],
    dataBindable: true,
    styles: ['margin', 'padding', 'opacity', 'alignSelf'],
  },

  icon: {
    type: 'icon',
    category: 'display',
    description: 'Displays an icon by name from the icon set',
    props: {
      name: {
        type: 'string',
        required: true,
        description: 'Icon name identifier',
      },
      size: {
        type: 'number',
        required: false,
        defaultValue: 24,
        description: 'Icon size in pixels',
      },
      color: {
        type: 'string',
        required: false,
        description: 'Icon color (hex or theme token)',
      },
    },
    children: false,
    events: ['onPress'],
    dataBindable: false,
    styles: ['margin', 'marginTop', 'marginBottom', 'opacity', 'alignSelf'],
  },

  loading: {
    type: 'loading',
    category: 'display',
    description: 'Loading indicator with spinner, progress bar, overlay, and skeleton variants',
    props: {
      size: {
        type: 'string',
        required: false,
        defaultValue: 'md',
        enum: ['sm', 'md', 'lg'],
        description: 'Spinner size (applies to spinner and overlay variants)',
      },
      color: {
        type: 'string',
        required: false,
        description: 'Primary color for spinner or progress bar',
      },
      loadingVariant: {
        type: 'string',
        required: false,
        defaultValue: 'spinner',
        enum: ['spinner', 'progress', 'overlay', 'skeleton'],
        description: 'Loading display variant',
      },
      loadingText: {
        type: 'string',
        required: false,
        description: 'Text label displayed with the loader (supports expressions)',
      },
      progress: {
        type: 'string',
        required: false,
        description: 'Progress value 0-100 for determinate progress bar (expression)',
      },
      loadingDirection: {
        type: 'string',
        required: false,
        defaultValue: 'vertical',
        enum: ['vertical', 'horizontal'],
        description: 'Layout direction for spinner + text arrangement',
      },
      indeterminate: {
        type: 'boolean',
        required: false,
        description: 'When true, progress bar animates infinitely instead of showing a fixed value',
      },
      textAlign: {
        type: 'string',
        required: false,
        defaultValue: 'left',
        enum: ['left', 'center', 'right'],
        description: 'Text alignment for progress label and percentage',
      },
      showPercent: {
        type: 'boolean',
        required: false,
        description: 'Whether to show the percentage value (auto-hidden in indeterminate mode)',
      },
      skeletonPreset: {
        type: 'string',
        required: false,
        defaultValue: 'list-item',
        enum: ['list-item', 'card', 'profile', 'paragraph', 'custom'],
        description: 'Preset skeleton layout pattern',
      },
      skeletonRows: {
        type: 'number',
        required: false,
        description: 'Number of text lines in skeleton preset',
      },
      skeletonAvatar: {
        type: 'boolean',
        required: false,
        description: 'Show avatar circle in skeleton preset',
      },
      skeletonAvatarSize: {
        type: 'number',
        required: false,
        description: 'Avatar circle diameter in pixels',
      },
      skeletonGap: {
        type: 'number',
        required: false,
        description: 'Gap between skeleton items in pixels',
      },
      skeletonLayout: {
        type: 'array',
        required: false,
        description: 'Array of skeleton placeholder shapes (for custom preset)',
      },
    },
    children: false,
    events: [],
    dataBindable: true,
    styles: ['padding', 'margin', 'backgroundColor', 'borderRadius', 'width', 'height', 'alignSelf', 'opacity'],
  },

  // ---------------------------------------------------------------------------
  // Input Components
  // ---------------------------------------------------------------------------
  input: {
    type: 'input',
    category: 'input',
    description: 'Text input field with validation support',
    props: {
      id: { type: 'string', required: false, description: 'Stable validation field ID' },
      bind: { type: 'string', required: false, description: 'State key or $state.key' },
      placeholder: {
        type: 'string',
        required: false,
        description: 'Placeholder text shown when empty',
      },
      value: {
        type: 'expression',
        required: false,
        description: 'Bound value expression (e.g., $state.fieldName)',
      },
      suggestionsSource:{type:'string',required:false,description:'Static GET source of suggested strings. Manual input stays available.'},
      multiline: { type: 'boolean', required: false, description: 'Allow line breaks' },
      maxLength: { type: 'number', required: false, description: 'Maximum text length' },
      inputFormat: {type:'string',required:false,enum:['text','number','currency','phone'],description:'Save text, an exact decimal string, money in minor units, or a phone string with optional +'},
      currencyCode: {type:'string',required:false,description:'Three uppercase letters, e.g. EGP'},
      fractionDigits: {type:'number',required:false,description:'0–12 places. Defaults to 2 for currency and 6 for numbers'},
      minValue: {type:'number',required:false,description:'Inclusive minimum in major units'},
      maxValue: {type:'number',required:false,description:'Inclusive maximum in major units'},
      keyboardType: {
        type: 'string',
        required: false,
        enum: ['default', 'numeric', 'email-address', 'phone-pad'],
        defaultValue: 'default',
        description: 'Keyboard type for mobile input',
      },
      secureEntry: {
        type: 'boolean',
        required: false,
        description: 'Mask input for passwords',
      },
      label: {
        type: 'string',
        required: false,
        description: 'Label displayed above the input',
      },
    },
    children: false,
    events: ['onChange', 'onBlur', 'onFocus'],
    dataBindable: true,
    styles: [
      'fontSize', 'color', 'backgroundColor',
      'borderColor', 'borderWidth', 'borderRadius', 'borderStyle',
      'padding', 'margin', 'marginTop', 'marginBottom', 'opacity',
      'width', 'minWidth', 'maxWidth', 'alignSelf', 'flex',
    ],
  },

  // ---------------------------------------------------------------------------
  // Action Components
  // ---------------------------------------------------------------------------
  button: {
    type: 'button',
    category: 'action',
    description: 'Touchable button with label and optional loading/disabled state',
    props: {
      icon: { type: 'string', required: false, description: 'Icon name, e.g. add, edit or search' },
      iconPosition: { type: 'string', required: false, enum: ['left','right'], description: 'Side of the visible label' },
      iconOnly: { type: 'boolean', required: false, description: 'Hide the text but keep label as the accessible name' },
      floating: { type: 'boolean', required: false, description: 'Pin at the bottom end. Place directly under the screen layout' },
      label: {
        type: 'string',
        required: true,
        description: 'Button text label',
      },
      variant: {
        type: 'string',
        required: false,
        defaultValue: 'primary',
        enum: ['primary', 'secondary', 'outline', 'text'],
        description: 'Button visual variant',
      },
      disabled: {
        type: 'expression',
        required: false,
        description: 'Expression that evaluates to boolean for disabled state',
      },
      loading: {
        type: 'expression',
        required: false,
        description: 'Expression that evaluates to boolean for loading state',
      },
    },
    children: false,
    events: ['onPress'],
    dataBindable: false,
    styles: [
      'backgroundColor', 'color', 'borderRadius', 'borderWidth', 'borderColor', 'borderStyle',
      'padding', 'margin', 'marginTop', 'marginBottom', 'opacity',
      'width', 'minWidth', 'maxWidth', 'height', 'alignSelf',
    ],
  },

  // ---------------------------------------------------------------------------
  // Layout Components
  // ---------------------------------------------------------------------------
  row: {
    type: 'row',
    category: 'layout',
    description: 'Horizontal flex container for side-by-side children',
    props: {
      gap: {
        type: 'number',
        required: false,
        description: 'Spacing between children in pixels',
      },
      alignItems: {
        type: 'string',
        required: false,
        enum: ['flex-start', 'center', 'flex-end', 'stretch'],
        description: 'Cross-axis alignment',
      },
      justifyContent: {
        type: 'string',
        required: false,
        enum: ['flex-start', 'center', 'flex-end', 'space-between', 'space-around'],
        description: 'Main-axis alignment',
      },
      wrap: {
        type: 'boolean',
        required: false,
        description: 'Whether children wrap to the next line',
      },
    },
    children: true,
    events: [],
    dataBindable: false,
    styles: [
      'padding', 'paddingHorizontal', 'paddingVertical',
      'margin', 'marginTop', 'marginBottom',
      'backgroundColor', 'borderRadius', 'borderWidth', 'borderColor', 'borderStyle',
      'gap', 'flex', 'width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight',
      'opacity', 'overflow', 'alignSelf',
    ],
  },

  carousel: {
    type:'carousel',category:'layout',description:'Manual swipe pager with previous and next controls',children:true,dataBindable:true,
    props:{
      id:{type:'string',required:true,description:'Unique pager ID'},
      label:{type:'string',required:true,description:'Accessible carousel name'},
      bind:{type:'string',required:false,description:'State key for the zero-based page index. Defaults to ID'},
      gallery:{type:'boolean',required:false,description:'Image pages only. Show nearby thumbnails and enable full-screen zoom.'},
      pageHeight:{type:'number',required:false,description:'Page height from 80 to 1200, default 220'},
      initialPage:{type:'number',required:false,description:'Starting index before saved state, counting from zero'},
      dataSource:{type:'string',required:false,description:'Optional array source. Use one child as the repeated page with $item and $index'},
      emptyMessage:{type:'string',required:false,description:'Message for an empty array'},
      prevLabel:{type:'string',required:false,description:'Previous page label'},
      nextLabel:{type:'string',required:false,description:'Next page label'},
    },events:['onChange'],styles:[],
  },
  stack: {
    type: 'stack', category: 'layout', description: 'Stack for layered content in reading order', children: true, dataBindable: false,
    props: {
      stackHeight: { type: 'number', required: false, description: 'Height from 48 to 1600. Defaults to 240.' },
      stackRadius: { type: 'number', required: false, description: 'Corner radius from 0 to 96' },
    }, events: [], styles: ['backgroundColor'],
  },
  stack_layer: {
    type: 'stack_layer', category: 'layout', description: 'Stack layer for layered content in reading order', children: true, dataBindable: false,
    props: {
      anchor: { type: 'string', required: false, enum: ['fill','top-start','top-center','top-end','center-start','center','center-end','bottom-start','bottom-center','bottom-end'], description: 'Start and end mirror automatically in RTL' },
      inset: { type: 'number', required: false, description: 'Inset from all edges, 0 to 96' },
      decorative: { type: 'boolean', required: false, description: 'Pass through touches and hide decoration from screen readers' },
      gradientFrom: { type: 'string', required: false, description: 'Top color, #RRGGBB or #RRGGBBAA' },
      gradientTo: { type: 'string', required: false, description: 'Bottom color, #RRGGBB or #RRGGBBAA' },
    }, events: [], styles: ['backgroundColor'],
  },
  action_bar: {
    type: 'action_bar', category: 'layout', description: 'Pinned toolbar or bottom actions outside the scrolling body', children: true, dataBindable: false,
    props: {
      placement: { type: 'string', required: false, enum: ['top','bottom'], description: 'Pinned edge of the screen. Defaults to bottom.' },
      gap: { type: 'number', required: false, description: 'Space between children' },
      barPadding: { type: 'number', required: false, description: 'Inner spacing before safe area insets' },
    }, events: [], styles: ['backgroundColor'],
  },
  form: {
    type: 'form', category: 'layout', description: 'Validate mounted fields before running the submit action', children: true, dataBindable: false,
    props: {
      label: { type: 'string', required: true, description: 'Submit button label' },
      gap: { type: 'number', required: false, description: 'Space between fields' },
    }, events: ['onPress'], styles: [],
  },
  column: {
    type: 'column',
    category: 'layout',
    description: 'Vertical flex container for stacked children',
    props: {
      gap: {
        type: 'number',
        required: false,
        description: 'Spacing between children in pixels',
      },
      alignItems: {
        type: 'string',
        required: false,
        enum: ['flex-start', 'center', 'flex-end', 'stretch'],
        description: 'Cross-axis alignment',
      },
      justifyContent: {
        type: 'string',
        required: false,
        enum: ['flex-start', 'center', 'flex-end', 'space-between', 'space-around'],
        description: 'Main-axis alignment',
      },
    },
    children: true,
    events: [],
    dataBindable: false,
    styles: [
      'padding', 'paddingHorizontal', 'paddingVertical',
      'margin', 'marginTop', 'marginBottom',
      'backgroundColor', 'borderRadius', 'borderWidth', 'borderColor', 'borderStyle',
      'gap', 'flex', 'width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight',
      'opacity', 'overflow', 'alignSelf',
    ],
  },

  card: {
    type: 'card',
    category: 'layout',
    description: 'Elevated container with shadow and rounded corners',
    props: {
      elevation: {
        type: 'number',
        required: false,
        defaultValue: 2,
        description: 'Shadow elevation level',
      },
      borderRadius: {
        type: 'number',
        required: false,
        defaultValue: 8,
        description: 'Corner radius in pixels',
      },
    },
    children: true,
    events: ['onPress'],
    dataBindable: false,
    styles: [
      'padding', 'paddingHorizontal', 'paddingVertical',
      'margin', 'marginTop', 'marginBottom',
      'backgroundColor', 'borderRadius', 'borderWidth', 'borderColor', 'borderStyle',
      'opacity', 'elevation', 'shadowColor', 'shadowOffset', 'shadowOpacity', 'shadowRadius',
      'width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight',
      'overflow', 'alignSelf',
    ],
  },

  scroll: {
    type: 'scroll',
    category: 'layout',
    description: 'Scrollable container for overflow content',
    props: {
      direction: {
        type: 'string',
        required: false,
        defaultValue: 'vertical',
        enum: ['vertical', 'horizontal'],
        description: 'Scroll direction',
      },
      showIndicator: {
        type: 'boolean',
        required: false,
        defaultValue: true,
        description: 'Whether to show the scroll indicator',
      },
      maxHeight: {
        type: 'number',
        required: false,
        description: 'Maximum height in pixels before scrolling',
      },
    },
    children: true,
    events: ['onScroll'],
    dataBindable: false,
    styles: ['height', 'maxHeight', 'padding', 'backgroundColor', 'flex', 'width', 'alignSelf'],
  },

  safe_area_view: {
    type: 'safe_area_view',
    category: 'layout',
    description: 'Wrapper that adds padding for device safe areas (notch, Dynamic Island, home indicator)',
    props: {
      edges: {
        type: 'array',
        required: false,
        description: 'Which edges to pad: top, bottom, left, right. Defaults to all.',
      },
    },
    children: true,
    events: [],
    dataBindable: false,
    styles: ['padding', 'margin', 'flex', 'width', 'height', 'backgroundColor'],
  },

  spacer: {
    type: 'spacer',
    category: 'layout',
    description: 'Empty spacing element',
    props: {
      size: {
        type: 'number',
        required: false,
        defaultValue: 16,
        description: 'Spacer size in pixels',
      },
    },
    children: false,
    events: [],
    dataBindable: false,
    styles: [],
  },

  // ---------------------------------------------------------------------------
  // Data Components
  // ---------------------------------------------------------------------------
  repeater: {
    type: 'repeater',
    category: 'data',
    description: 'Iterates over a data source and renders a template for each item',
    props: {
      dataSource: {
        type: 'string',
        required: true,
        description: 'Data binding expression for the array (e.g., $data.items)',
      },
      emptyMessage: {
        type: 'string',
        required: false,
        defaultValue: 'No items',
        description: 'Message displayed when the data source is empty',
      },
    },
    children: true,
    events: [],
    dataBindable: true,
    styles: ['gap', 'padding', 'margin', 'marginTop', 'marginBottom', 'alignSelf'],
  },

  data_region: {
    type: 'data_region', category: 'data', description: 'Source-specific loading, empty, offline, retry and refresh states', children: true, dataBindable: true,
    props: {
      dataSource: { type: 'string', required: true, description: 'Name of the GET data source' },
      loadingMessage: { type: 'string', required: false, description: 'Initial load' },
      refreshingMessage: { type: 'string', required: false, description: 'Refreshing existing content' },
      emptyMessage: { type: 'string', required: false, description: 'No results' },
      errorMessage: { type: 'string', required: false, description: 'Request failed' },
      offlineMessage: { type: 'string', required: false, description: 'Connection unavailable' },
      retryLabel: { type: 'string', required: false, description: 'Retry action' },
      refreshLabel: { type: 'string', required: false, description: 'Refresh action' },
      gap: { type: 'number', required: false, description: 'Spacing between children' },
    }, events: [], styles: [],
  },
  collection_view: {
    type: 'collection_view', category: 'data', description: 'Search, filter and sort a list or grid with configurable record fields', children: false, dataBindable: true,
    props: {
      dataSource: { type: 'string', required: true, description: 'Source array' },
      idField: { type: 'string', required: false, description: 'Unique record key' },
      titleField: { type: 'string', required: false, description: 'Title' },
      detailField: { type: 'string', required: false, description: 'Subtitle' },
      categoryField: { type: 'string', required: false, description: 'Filter group' },
      priceField: { type: 'string', required: false, description: 'Trailing value' },
      placeholder: { type: 'string', required: false, description: 'Search hint' },
      emptyMessage: { type: 'string', required: false, description: 'No matching rows' },
      displayMode: { type: 'string', required: false, enum: ['list','grid','adaptive','history','inbox'], description: 'Inbox groups notifications by read status. History preserves event order in a read-only list. Adaptive opens details before running an action' },
      splitView: { type: 'boolean', required: false, defaultValue: true, description: 'Adaptive only. Show both panes from 600 units wide (default on)' },
      detailActionLabel: { type: 'string', required: false, description: 'Adaptive detail button for onPress' },
    }, events: ['onPress'], styles: [],
  },
  comparison_list: {
    type: 'comparison_list', category: 'data', description: 'Search, filter and compare by stable row ID',
    props: {
      dataSource: { type: 'string', required: true, description: 'Data source name' },
      placeholder: { type: 'string', required: false, description: 'Search hint' },
      label: { type: 'string', required: false, description: 'Comparison action' },
      emptyMessage: { type: 'string', required: false, description: 'No matching rows' },
    },
    children: false, events: [], dataBindable: true, styles: [],
  },

  conditional: {
    type: 'conditional',
    category: 'data',
    description: 'Conditionally renders children based on an expression',
    props: {
      visible: {
        type: 'expression',
        required: true,
        description: 'Expression that evaluates to boolean',
      },
    },
    children: true,
    events: [],
    dataBindable: true,
    styles: [],
  },

  // ---------------------------------------------------------------------------
  // Advanced Components (Phase 4)
  // ---------------------------------------------------------------------------
  table: {
    type: 'table',
    category: 'data',
    description: 'Data table with column headers and scrollable rows',
    props: {
      columns: {
        type: 'array',
        required: true,
        description: 'Column definitions with key, label, and optional width',
      },
      data: {
        type: 'array',
        required: true,
        description: 'Array of row data objects',
      },
      maxRows: {
        type: 'number',
        required: false,
        description: 'Maximum number of rows to display',
      },
    },
    children: false,
    events: ['onPress'],
    dataBindable: true,
    styles: [
      'padding', 'margin', 'marginTop', 'marginBottom', 'backgroundColor',
      'borderRadius', 'borderWidth', 'borderColor', 'borderStyle',
      'width', 'maxWidth', 'maxHeight', 'overflow', 'alignSelf', 'opacity',
    ],
  },

  select: {
    type: 'select',
    category: 'input',
    description: 'Dropdown select input with options list',
    props: {
      multiple: { type: 'boolean', required: false, description: 'Search and choose multiple options' },
      selectionLimit: { type: 'number', required: false, description: 'Maximum choices in multiple mode' },
      optionsSource: { type: 'string', required: false, description: 'Optional data source of label/value pairs for multiple mode' },
      id: { type: 'string', required: false, description: 'Stable validation field ID' },
      bind: { type: 'string', required: false, description: 'State key or $state.key' },
      label: { type: 'string', required: false, description: 'Field label' },
      options: {
        type: 'array',
        required: true,
        description: 'Array of option objects with label and value',
      },
      placeholder: {
        type: 'string',
        required: false,
        description: 'Placeholder text when no option is selected',
      },
      disabled: {
        type: 'expression',
        required: false,
        description: 'Expression that evaluates to boolean for disabled state',
      },
    },
    children: false,
    events: ['onChange'],
    dataBindable: true,
    styles: [
      'fontSize', 'color', 'backgroundColor',
      'borderColor', 'borderWidth', 'borderRadius', 'borderStyle',
      'padding', 'margin', 'marginTop', 'marginBottom', 'opacity',
      'width', 'minWidth', 'maxWidth', 'alignSelf', 'flex',
    ],
  },

  slider: {
    type:'slider', category:'input', description:'Slider', children:false, dataBindable:true,
    props:{
      id:{type:'string',required:true,description:'Unique field ID'},
      label:{type:'string',required:true,description:'Accessible field label'},
      bind:{type:'string',required:false,description:'State key, defaults to ID'},
      minValue:{type:'number',required:false,description:'Lower limit, defaults to 0'},
      maxValue:{type:'number',required:false,description:'Upper limit, defaults to 100'},
      increment:{type:'number',required:false,description:'Positive step dividing the span, defaults to 1'},
      startValue:{type:'number',required:false,description:'Starting value, defaults to the minimum'},
      unit:{type:'string',required:false,description:'Displayed unit such as EGP or %'},
      disabled:{type:'expression',required:false,description:'Disable dragging and entry'},
    }, events:['onChange','onCommit'], styles:[],
  },
  range_selector: {
    type:'range_selector', category:'input', description:'Range selector', children:false, dataBindable:true,
    props:{
      id:{type:'string',required:true,description:'Unique field ID'},
      label:{type:'string',required:true,description:'Accessible field label'},
      bind:{type:'string',required:false,description:'State key, defaults to ID'},
      minValue:{type:'number',required:false,description:'Lower limit, defaults to 0'},
      maxValue:{type:'number',required:false,description:'Upper limit, defaults to 100'},
      increment:{type:'number',required:false,description:'Positive step dividing the span, defaults to 1'},
      startValue:{type:'number',required:false,description:'Starting value, defaults to the minimum'},
      endValue:{type:'number',required:false,description:'Starting upper value, defaults to the maximum'},
      unit:{type:'string',required:false,description:'Displayed unit such as EGP or %'},
      disabled:{type:'expression',required:false,description:'Disable dragging and entry'},
    }, events:['onChange','onCommit'], styles:[],
  },
  quantity_selector: {
    type:'quantity_selector', category:'input', description:'Quantity selector', children:false, dataBindable:true,
    props:{
      id:{type:'string',required:true,description:'Unique field ID'},
      label:{type:'string',required:true,description:'Accessible quantity label'},
      bind:{type:'string',required:false,description:'State key for the whole number, defaults to ID'},
      minValue:{type:'number',required:false,description:'Starting quantity and minimum, defaults to 0'},
      maxValue:{type:'number',required:false,description:'Inclusive maximum quantity'},
      increment:{type:'number',required:false,description:'Positive whole units per step, defaults to 1'},
      stockBinding:{type:'expression',required:false,description:'Live stock limit, e.g. $state.stock or $data.product.available'},
      disabled:{type:'expression',required:false,description:'Disable direct entry and buttons'},
    }, events:['onChange'], styles:[],
  },
  segmented_control: {
    type: 'segmented_control', category: 'input', description: 'Segmented control', children: false, dataBindable: true,
    props: {
      id: { type: 'string', required: true, description: 'Unique field ID' },
      label: { type: 'string', required: true, description: 'Accessible field label' },
      bind: { type: 'string', required: false, description: 'State binding' },
      disabled: { type: 'expression', required: false, description: 'Disable interaction' },
      initialValue: { type:'string', required:false, description:'Enabled option value used only when no saved state exists' },
      options: { type: 'array', required: true, description: 'Choices with label, value and optional disabled flag' },
    }, events: ['onChange'], styles: [],
  },
  radio_group: {
    type: 'radio_group', category: 'input', description: 'Radio group', children: false, dataBindable: true,
    props: {
      id: { type: 'string', required: true, description: 'Unique field ID' },
      label: { type: 'string', required: true, description: 'Accessible field label' },
      bind: { type: 'string', required: false, description: 'State binding' },
      disabled: { type: 'expression', required: false, description: 'Disable interaction' },
      rating: {type:'boolean',required:false,description:'Display an ordered scale of whole-number radio choices'},
      showStars: {type:'boolean',required:false,description:'Show cumulative stars with the scores'},
      allowClear: {type:'boolean',required:false,description:'Let the user clear a rating without choosing zero'},
      options: { type: 'array', required: true, description: 'Choices with label, value and optional disabled flag' },
    }, events: ['onChange'], styles: [],
  },
  switch: {
    type: 'switch', category: 'input', description: 'Switch', children: false, dataBindable: true,
    props: {
      id: { type: 'string', required: true, description: 'Unique field ID' },
      label: { type: 'string', required: true, description: 'Accessible field label' },
      bind: { type: 'string', required: false, description: 'State binding' },
      disabled: { type: 'expression', required: false, description: 'Disable interaction' },
    }, events: ['onChange'], styles: [],
  },
  checkbox: {
    type: 'checkbox',
    category: 'input',
    description: 'Toggle checkbox with label',
    props: {
      id: { type: 'string', required: false, description: 'Stable validation field ID' },
      bind: { type: 'string', required: false, description: 'State key or $state.key' },
      label: {
        type: 'string',
        required: false,
        description: 'Label text displayed next to the checkbox',
      },
      disabled: {
        type: 'expression',
        required: false,
        description: 'Expression that evaluates to boolean for disabled state',
      },
    },
    children: false,
    events: ['onChange'],
    dataBindable: true,
    styles: ['padding', 'margin', 'marginTop', 'marginBottom', 'opacity', 'alignSelf'],
  },

  camera_view: {
    type: 'camera_view',
    category: 'input',
    description: 'Live camera viewfinder — children render as overlays on top of feed',
    props: {
      cameraFacing: {
        type: 'string',
        required: false,
        defaultValue: 'back',
        enum: ['front', 'back'],
        description: 'Camera direction (supports $state expressions)',
      },
      shape: {
        type: 'string',
        required: false,
        defaultValue: 'rounded',
        enum: ['circle', 'square', 'rounded'],
        description: 'Viewfinder mask shape',
      },
      mirror: {
        type: 'boolean',
        required: false,
        description: 'Mirror the camera feed (auto-enabled for front camera if not set)',
      },
    },
    children: true,
    events: [],
    dataBindable: false,
    styles: [
      'width', 'height', 'borderRadius', 'borderWidth', 'borderColor',
      'margin', 'marginTop', 'marginBottom', 'padding', 'alignSelf',
      'aspectRatio', 'overflow', 'opacity',
    ],
  },

  barcode_scanner: {
    type: 'barcode_scanner',
    category: 'input',
    description: 'Live camera barcode/QR scanner — children render as overlays on top of feed. Fires onScan with { value, format } when a code is detected.',
    props: {
      formats: {
        type: 'array',
        required: false,
        defaultValue: ['qr', 'ean-13', 'code-128'],
        description: 'Barcode formats to detect: qr, ean-13, ean-8, upc-a, upc-e, code-128, code-39, code-93, itf, codabar, pdf-417, data-matrix, aztec',
      },
      cameraFacing: {
        type: 'string',
        required: false,
        defaultValue: 'back',
        enum: ['front', 'back'],
        description: 'Camera direction',
      },
      torch: {
        type: 'boolean',
        required: false,
        defaultValue: false,
        description: 'Enable flashlight / torch',
      },
      scanInterval: {
        type: 'number',
        required: false,
        defaultValue: 1500,
        description: 'Minimum ms between scan events (prevents duplicate reads)',
      },
      active: {
        type: 'expression',
        required: false,
        defaultValue: true,
        description: 'Enable/disable scanning (e.g. $state.scanning). Camera feed stays visible when false.',
      },
    },
    children: true,
    events: ['onScan'],
    dataBindable: false,
    styles: [
      'width', 'height', 'borderRadius', 'borderWidth', 'borderColor',
      'margin', 'marginTop', 'marginBottom', 'padding', 'alignSelf',
      'aspectRatio', 'overflow', 'opacity',
    ],
  },

  messages: {
    type:'messages',category:'display',description:'Host conversation with delivery status and retry', children:false, dataBindable:false,
    props:{
      label:{type:'string',required:false,description:'Conversation heading'},
      threadId:{type:'string',required:true,description:'Static thread alias authorized by the host'},
      allowAttachments:{type:'boolean',required:false,description:'Enable file attachments through the host upload service'},
    },
    events:[],styles:['margin','marginTop','marginBottom','padding','width','alignSelf'],
  },
  payment_result: {
    type:'payment_result',category:'display',description:'Show payment status verified by the checkout host', children:false, dataBindable:false,
    props:{label:{type:'string',required:false,description:'Payment status heading'}},
    events:[],styles:['margin','marginTop','marginBottom','padding','width','alignSelf'],
  },
  document_viewer: {
    type:'document_viewer',category:'display',description:'Read an approved PDF or text document in app', children:false, dataBindable:true,
    props:{
      label:{type:'string',required:true,description:'Accessible document title'},
      dataSource:{type:'string',required:true,description:'No-cache GET returning reference, contentType and expiresAt in Unix milliseconds'},
      allowShare:{type:'boolean',required:false,description:'Offer Share only with host authorization'},
      allowDownload:{type:'boolean',required:false,description:'Offer Download only with host authorization'},
    },
    events:['onDismiss','onError'],styles:['margin','marginTop','marginBottom','padding','width','alignSelf'],
  },
  media_player: {
    type:'media_player',category:'display',description:'Host-managed video or audio with accessible alternatives', children:false, dataBindable:false,
    props:{
      mediaKind:{type:'string',required:true,enum:['video','audio'],description:'Video or audio playback'},
      label:{type:'string',required:true,description:'Accessible media title'},
      source:{type:'string',required:true,description:'Approved HTTPS media URL'},
      poster:{type:'string',required:false,description:'HTTPS poster image'},
      captions:{type:'string',required:false,description:'HTTPS WebVTT track for video'},
      captionLanguage:{type:'string',required:false,description:'Two-letter caption language such as en or ar'},
      transcript:{type:'string',required:false,description:'Required for audio and video without captions'},
    },
    events:['onComplete','onError'],styles:['margin','marginTop','marginBottom','padding','width','alignSelf'],
  },
  code_display: {
    type:'code_display', category:'display', description:'Display an expiring QR or Code 128 pass', children:false, dataBindable:true,
    props:{
      label:{type:'string',required:false,description:'Accessible pass name'},
      codeFormat:{type:'string',required:true,enum:['qr','code-128'],description:'QR (128 printable ASCII characters) or Code 128 (16)'},
      dataSource:{type:'string',required:true,description:'GET source name with no-cache policy'},
      valueField:{type:'string',required:true,description:'Response field containing the code string'},
      expiryField:{type:'string',required:true,description:'Response field containing Unix expiry in milliseconds'},
      fallbackField:{type:'string',required:false,description:'Optional separate approved, readable ID'},
      refreshLabel:{type:'string',required:false,description:'Button label for requesting a fresh code'},
    },
    events:[],styles:['margin','marginTop','marginBottom','padding','alignSelf'],
  },
  location_picker: {
    type:'location_picker', category:'input', description:'Search branch addresses and optionally choose a point', children:false, dataBindable:true,
    props:{
      id:{type:'string',required:true,description:'Unique field ID'},
      bind:{type:'string',required:false,description:'State key for a place ID or coordinates'},
      label:{type:'string',required:false,description:'Field label'},
      places:{type:'array',required:true,description:'1–50 branches with unique id, name, address, numeric latitude and longitude'},
      allowCoordinates:{type:'boolean',required:false,description:'Allow manual coordinates or a dropped pin'},
      useCurrentLocation:{type:'boolean',required:false,description:'Offer foreground location with confirmation. Requires allowCoordinates'},
      disabled:{type:'expression',required:false,description:'Disable location changes'},
    },
    events:['onChange','onError'],
    styles:['margin','marginTop','marginBottom','padding','opacity','width','alignSelf'],
  },
  signature_capture: {
    type:'signature_capture',category:'input',description:'Review consent and submit a signature attachment', children:false, dataBindable:true,
    props:{
      id:{type:'string',required:true,description:'Unique signature field ID'},
      bind:{type:'string',required:false,description:'State key for the completed receipt'},
      label:{type:'string',required:false,description:'Field label'},
      consentId:{type:'string',required:true,description:'Versioned ID for this consent text'},
      consentText:{type:'string',required:true,description:'Exact statement reviewed before submission'},
      disabled:{type:'expression',required:false,description:'Disable capture'},
    },
    events:['onChange','onError','onDismiss'],styles:['margin','marginTop','marginBottom','padding','width','alignSelf'],
  },
  file_upload: {
    type:'file_upload', category:'input',
    description:'Select and upload one attachment through a trusted host', children:false, dataBindable:true,
    props:{
      id:{type:'string',required:true,description:'Unique field ID'},
      bind:{type:'string',required:false,description:'State key for the opaque attachment ID'},
      label:{type:'string',required:false,description:'Upload button label'},
      accept:{type:'array',required:false,description:'Allowed MIME types from application/pdf, image/jpeg, image/png'},
      maxSize:{type:'number',required:false,description:'Maximum bytes per file (default 5242880)'},
      disabled:{type:'expression',required:false,description:'Disable file selection'},
    },
    events:['onChange','onError'],
    styles:['margin','marginTop','marginBottom','padding','opacity','width','alignSelf'],
  },

  chart: {
    type: 'chart',
    category: 'display',
    description: 'Chart visualization (bar, line, pie, donut, gauge)',
    props: {
      chartType: {
        type: 'string',
        required: true,
        enum: ['bar', 'line', 'pie', 'donut', 'gauge'],
        description: 'Type of chart to render',
      },
      chartData: {
        type: 'array',
        required: true,
        description: 'Array of data points for the chart',
      },
      chartSeries: {
        type: 'array',
        required: false,
        description: 'Multi-series configuration array',
      },
      chartLabel: {
        type: 'string',
        required: false,
        description: 'Label key in data items',
      },
      chartValue: {
        type: 'string',
        required: false,
        description: 'Value key in data items',
      },
      chartYAxis: {
        type: 'object',
        required: false,
        description: 'Y-axis configuration',
      },
      chartAnnotations: {
        type: 'array',
        required: false,
        description: 'Data point annotations',
      },
      chartShowLegend: {
        type: 'boolean',
        required: false,
        description: 'Show chart legend',
      },
      chartShowGrid: {
        type: 'boolean',
        required: false,
        description: 'Show grid lines',
      },
      chartTitle: {
        type: 'string',
        required: false,
        description: 'Chart title override',
      },
    },
    children: false,
    events: [],
    dataBindable: true,
    styles: [
      'width', 'height', 'minHeight', 'maxHeight', 'padding', 'margin', 'marginTop', 'marginBottom',
      'backgroundColor', 'borderRadius', 'borderWidth', 'borderColor', 'alignSelf', 'opacity',
    ],
  },

  accordion: {
    type: 'accordion',
    category: 'layout',
    description: 'Container that groups collapsible accordion items',
    props: {
      allowMultiple: {
        type: 'boolean',
        required: false,
        description: 'Whether multiple items can be expanded simultaneously',
      },
      variant: {
        type: 'string',
        required: false,
        defaultValue: 'default',
        enum: ['default', 'bordered', 'separated'],
        description: 'Visual style: default (flush), bordered (outlined box), separated (gap between items)',
      },
    },
    children: true,
    events: [],
    dataBindable: false,
    styles: [
      'padding', 'margin', 'marginTop', 'marginBottom', 'backgroundColor', 'borderRadius',
      'borderWidth', 'borderColor', 'overflow', 'alignSelf', 'opacity',
    ],
  },

  accordion_item: {
    type: 'accordion_item',
    category: 'layout',
    description: 'Collapsible section with header and expandable content area',
    props: {
      title: {
        type: 'string',
        required: true,
        description: 'Header title text',
      },
      subtitle: {
        type: 'string',
        required: false,
        description: 'Secondary text below the title',
      },
      icon: {
        type: 'string',
        required: false,
        description: 'Icon name displayed in the header',
      },
      iconPosition: {
        type: 'string',
        required: false,
        defaultValue: 'left',
        enum: ['left', 'right'],
        description: 'Icon placement relative to the title',
      },
      defaultExpanded: {
        type: 'boolean',
        required: false,
        description: 'Whether this item starts in the expanded state',
      },
      disabled: {
        type: 'expression',
        required: false,
        description: 'Expression that evaluates to boolean for disabled state',
      },
      groupId: {
        type: 'string',
        required: false,
        description: 'State key for single-open behavior (only one item with same groupId open at a time)',
      },
    },
    children: true,
    events: ['onToggle'],
    dataBindable: false,
    styles: ['padding', 'margin', 'backgroundColor', 'borderRadius', 'borderWidth', 'borderColor', 'opacity'],
  },
  bottom_sheet: {
    type: 'bottom_sheet',
    category: 'layout',
    description: 'Expression-controlled sheet, anchored action menu or modal dialog',
    props: {
      presentation: { type: 'string', required: false, enum: ['sheet','menu','dialog'], description: 'Sheet uses isOpen. Menu and dialog have their own trigger and close after a choice.' },
      triggerLabel: { type: 'string', required: false, description: 'Menu or dialog opener. Defaults to the title.' },
      isOpen: {
        type: 'expression',
        required: false,
        description: 'Expression controlling sheet visibility (e.g., $state.showSheet)',
      },
      title: {
        type: 'string',
        required: false,
        description: 'Optional title displayed in the sheet header',
      },
      sheetHeight: {
        type: 'string',
        required: false,
        defaultValue: '50%',
        enum: ['auto', '25%', '33%', '50%', '60%', '75%', '90%'],
        description: 'Height of the sheet as a percentage of screen height',
      },
      showHandle: {
        type: 'boolean',
        required: false,
        defaultValue: true,
        description: 'Whether to show the drag handle bar at the top',
      },
      dismissable: {
        type: 'boolean',
        required: false,
        defaultValue: true,
        description: 'Whether tapping the backdrop dismisses the sheet',
      },
    },
    children: true,
    events: ['onDismiss'],
    dataBindable: false,
    styles: [
      'backgroundColor', 'borderRadius',
      'borderTopLeftRadius', 'borderTopRightRadius',
      'padding', 'paddingHorizontal', 'paddingVertical',
      'maxHeight', 'minHeight',
    ],
  },

  // ── Overlay Components ──────────────────────────
  scan_frame: {
    type: 'scan_frame',
    category: 'overlay',
    description: 'Rectangular frame guide for document scanning, positioned as overlay',
    props: {
      borderStyle: { type: 'string', required: false, defaultValue: 'dashed', enum: ['solid', 'dashed', 'dotted'], description: 'Border line style' },
      borderColor: { type: 'string', required: false, defaultValue: '#FFFFFF', description: 'Border color' },
      borderWidth: { type: 'number', required: false, defaultValue: 2, description: 'Border thickness' },
      cornerRadius: { type: 'number', required: false, defaultValue: 8, description: 'Frame corner radius' },
      inset: { type: 'number', required: false, defaultValue: 20, description: 'Margin from parent edges' },
      aspectRatio: { type: 'string', required: false, description: 'Constrain frame ratio (e.g. 3:2 for ID cards)' },
      label: { type: 'string', required: false, description: 'Optional instruction text below frame' },
      labelColor: { type: 'string', required: false, defaultValue: '#FFFFFF', description: 'Label text color' },
    },
    children: false,
    events: [],
    dataBindable: false,
    styles: ['opacity'],
  },

  corner_brackets: {
    type: 'corner_brackets',
    category: 'overlay',
    description: 'Four L-shaped corner markers for scan region, modern banking/QR style',
    props: {
      bracketSize: { type: 'number', required: false, defaultValue: 24, description: 'Length of each L arm' },
      bracketThickness: { type: 'number', required: false, defaultValue: 3, description: 'Line thickness' },
      bracketColor: { type: 'string', required: false, defaultValue: '#FFFFFF', description: 'Bracket color' },
      inset: { type: 'number', required: false, defaultValue: 20, description: 'Margin from parent edges' },
      aspectRatio: { type: 'string', required: false, description: 'Constrain region ratio' },
      animated: { type: 'boolean', required: false, description: 'Subtle pulse animation' },
    },
    children: false,
    events: [],
    dataBindable: false,
    styles: ['opacity'],
  },

  face_guide: {
    type: 'face_guide',
    category: 'overlay',
    description: 'Centered oval or circle guide for selfie/face positioning',
    props: {
      shape: { type: 'string', required: false, defaultValue: 'oval', enum: ['oval', 'circle'], description: 'Guide shape' },
      guideColor: { type: 'string', required: false, defaultValue: '#FFFFFF', description: 'Border color' },
      guideWidth: { type: 'number', required: false, defaultValue: 2, description: 'Border thickness' },
      size: { type: 'number', required: false, defaultValue: 70, description: 'Size as % of parent smaller dimension' },
      label: { type: 'string', required: false, description: 'Instruction text (e.g. Position your face)' },
      labelPosition: { type: 'string', required: false, defaultValue: 'bottom', enum: ['top', 'bottom'], description: 'Label placement' },
      labelColor: { type: 'string', required: false, defaultValue: '#FFFFFF', description: 'Label text color' },
      animated: { type: 'boolean', required: false, description: 'Gentle pulse animation' },
    },
    children: false,
    events: [],
    dataBindable: false,
    styles: ['opacity'],
  },

  grid_overlay: {
    type: 'grid_overlay',
    category: 'overlay',
    description: 'Rule-of-thirds or custom grid for composition/alignment',
    props: {
      rows: { type: 'number', required: false, defaultValue: 3, description: 'Number of horizontal divisions' },
      columns: { type: 'number', required: false, defaultValue: 3, description: 'Number of vertical divisions' },
      gridColor: { type: 'string', required: false, defaultValue: 'rgba(255,255,255,0.3)', description: 'Line color' },
      gridWidth: { type: 'number', required: false, defaultValue: 1, description: 'Line thickness' },
    },
    children: false,
    events: [],
    dataBindable: false,
    styles: ['opacity'],
  },

  crosshair: {
    type: 'crosshair',
    category: 'overlay',
    description: 'Center marker with optional circle ring for targeting/positioning',
    props: {
      size: { type: 'number', required: false, defaultValue: 40, description: 'Total crosshair size' },
      thickness: { type: 'number', required: false, defaultValue: 2, description: 'Line thickness' },
      color: { type: 'string', required: false, defaultValue: '#FFFFFF', description: 'Crosshair color' },
      showCircle: { type: 'boolean', required: false, description: 'Show ring around center' },
      circleRadius: { type: 'number', required: false, defaultValue: 20, description: 'Ring radius' },
      gap: { type: 'number', required: false, defaultValue: 6, description: 'Gap between center and line start' },
      animated: { type: 'boolean', required: false, description: 'Pulse animation' },
    },
    children: false,
    events: [],
    dataBindable: false,
    styles: ['opacity'],
  },

  scan_line: {
    type: 'scan_line',
    category: 'overlay',
    description: 'Animated horizontal line that sweeps vertically for scanning effect',
    props: {
      lineColor: { type: 'string', required: false, defaultValue: '#00FF00', description: 'Line color' },
      lineWidth: { type: 'number', required: false, defaultValue: 2, description: 'Line thickness' },
      speed: { type: 'string', required: false, defaultValue: 'medium', enum: ['slow', 'medium', 'fast'], description: 'Animation speed' },
      glowEffect: { type: 'boolean', required: false, defaultValue: true, description: 'Gradient glow trail behind line' },
      direction: { type: 'string', required: false, defaultValue: 'bounce', enum: ['down', 'up', 'bounce'], description: 'Sweep direction' },
    },
    children: false,
    events: [],
    dataBindable: false,
    styles: ['opacity'],
  },

  bottom_tab_navigator: {
    type: 'bottom_tab_navigator',
    category: 'layout',
    description: 'Tab bar at bottom with content above, containing tab_pane children',
    props: {
      activeTab: {
        type: 'expression',
        required: false,
        description: 'Active tab index (bind to $state for external control, defaults to 0)',
      },
      variant: {
        type: 'string',
        required: false,
        defaultValue: 'default',
        enum: ['default', 'pills', 'underline'],
        description: 'Tab bar visual style',
      },
      scrollable: {
        type: 'boolean',
        required: false,
        description: 'Enable horizontal scrolling for many tabs',
      },
    },
    children: true,
    events: ['onTabChange'],
    dataBindable: false,
    styles: ['padding', 'margin', 'backgroundColor', 'borderRadius', 'borderWidth', 'borderColor', 'flex', 'height', 'opacity'],
  },

  top_tab_navigator: {
    type: 'top_tab_navigator',
    category: 'layout',
    description: 'Tab bar at top with content below, containing tab_pane children',
    props: {
      activeTab: {
        type: 'expression',
        required: false,
        description: 'Active tab index (bind to $state for external control, defaults to 0)',
      },
      variant: {
        type: 'string',
        required: false,
        defaultValue: 'default',
        enum: ['default', 'pills', 'underline'],
        description: 'Tab bar visual style',
      },
      scrollable: {
        type: 'boolean',
        required: false,
        description: 'Enable horizontal scrolling for many tabs',
      },
    },
    children: true,
    events: ['onTabChange'],
    dataBindable: false,
    styles: ['padding', 'margin', 'backgroundColor', 'borderRadius', 'borderWidth', 'borderColor', 'flex', 'height', 'opacity'],
  },

  stepper: {
    type: 'stepper',
    category: 'layout',
    description: 'Multi-step wizard with indicator bar and navigation buttons',
    props: {
      activeStep: {
        type: 'expression',
        required: false,
        description: 'Active step index (defaults to 0)',
      },
      variant: {
        type: 'string',
        required: false,
        defaultValue: 'horizontal',
        enum: ['horizontal', 'vertical'],
        description: 'Indicator layout direction',
      },
      indicatorSize: {
        type: 'string',
        required: false,
        defaultValue: 'default',
        enum: ['small', 'default', 'large'],
        description: 'Step indicator circle size',
      },
      connectorStyle: {
        type: 'string',
        required: false,
        defaultValue: 'solid',
        enum: ['solid', 'dashed', 'dotted'],
        description: 'Line style between step indicators',
      },
      showStepNumbers: {
        type: 'boolean',
        required: false,
        defaultValue: true,
        description: 'Show step numbers inside indicators',
      },
      completedIcon: {
        type: 'string',
        required: false,
        defaultValue: 'check',
        description: 'Icon name for completed steps',
      },
      showNavButtons: {
        type: 'boolean',
        required: false,
        defaultValue: true,
        description: 'Show Back/Next/Submit navigation buttons',
      },
      nextLabel: {
        type: 'string',
        required: false,
        defaultValue: 'Next',
        description: 'Next button label text',
      },
      prevLabel: {
        type: 'string',
        required: false,
        defaultValue: 'Back',
        description: 'Back button label text',
      },
      submitLabel: {
        type: 'string',
        required: false,
        defaultValue: 'Submit',
        description: 'Submit button label text (shown on last step)',
      },
      linear: {
        type: 'boolean',
        required: false,
        defaultValue: true,
        description: 'Enforce sequential step progression',
      },
      allowSkip: {
        type: 'boolean',
        required: false,
        description: 'Allow clicking any step indicator to jump to it',
      },
      indicatorColor: {
        type: 'string',
        required: false,
        description: 'Color for active/completed step indicators',
      },
      connectorColor: {
        type: 'string',
        required: false,
        description: 'Color for connector lines between indicators',
      },
      buttonVariant: {
        type: 'string',
        required: false,
        defaultValue: 'primary',
        enum: ['primary', 'outline', 'text'],
        description: 'Navigation button visual style',
      },
    },
    children: true,
    events: ['onStepChange', 'onComplete'],
    dataBindable: false,
    styles: [
      'padding', 'margin', 'marginTop', 'marginBottom', 'backgroundColor', 'borderRadius',
      'borderWidth', 'borderColor', 'flex', 'height', 'opacity',
    ],
  },

  step: {
    type: 'step',
    category: 'layout',
    description: 'Individual step content panel (child of stepper)',
    props: {
      title: {
        type: 'string',
        required: true,
        description: 'Step title displayed in the indicator bar',
      },
      subtitle: {
        type: 'string',
        required: false,
        description: 'Secondary text below the step title',
      },
      icon: {
        type: 'string',
        required: false,
        description: 'Icon name displayed in the step indicator circle',
      },
      optional: {
        type: 'boolean',
        required: false,
        description: 'Mark step as optional (shows "Optional" label)',
      },
      disabled: {
        type: 'expression',
        required: false,
        description: 'Expression that evaluates to boolean for disabled state',
      },
      validateFields: {
        type: 'string',
        required: false,
        description: 'Comma-separated field IDs to validate before advancing',
      },
    },
    children: true,
    events: [],
    dataBindable: false,
    styles: ['padding', 'margin', 'backgroundColor', 'flex', 'opacity'],
  },

  calendar: {
    type: 'calendar',
    category: 'input',
    description: 'Inline calendar month grid with optional time slots and availability indicators',
    props: {
      value: {
        type: 'expression',
        required: false,
        description: 'Bound value expression for selected date (e.g., $state.selectedDate)',
      },
      selectionMode: {
        type: 'string',
        required: false,
        defaultValue: 'single',
        enum: ['single', 'range', 'multiple'],
        description: 'Date selection behavior',
      },
      minDate: {
        type: 'string',
        required: false,
        description: 'Earliest selectable date (ISO 8601)',
      },
      maxDate: {
        type: 'string',
        required: false,
        description: 'Latest selectable date (ISO 8601)',
      },
      firstDayOfWeek: {
        type: 'number',
        required: false,
        defaultValue: 0,
        description: 'First day of week (0=Sunday, 1=Monday, ...)',
      },
      showHeader: {
        type: 'boolean',
        required: false,
        defaultValue: true,
        description: 'Show month/year header with navigation arrows',
      },
      showToday: {
        type: 'boolean',
        required: false,
        defaultValue: true,
        description: 'Highlight today\'s date',
      },
      showWeekNumbers: {
        type: 'boolean',
        required: false,
        description: 'Show ISO week numbers in left column',
      },
      selectedColor: {
        type: 'string',
        required: false,
        description: 'Background color for selected date circle',
      },
      todayColor: {
        type: 'string',
        required: false,
        description: 'Background color for today highlight',
      },
      headerColor: {
        type: 'string',
        required: false,
        description: 'Text color for month/year header',
      },
      dayNameColor: {
        type: 'string',
        required: false,
        description: 'Text color for day name headers (Sun, Mon, ...)',
      },
      selectedTextColor: {
        type: 'string',
        required: false,
        defaultValue: '#FFFFFF',
        description: 'Text color for the selected date (on top of selectedColor background)',
      },
      bookedTextColor: {
        type: 'string',
        required: false,
        defaultValue: '#C9C9C9',
        description: 'Text color for booked/unavailable dates (showWhen: showAvailability=true)',
      },
      markedDates: {
        type: 'expression',
        required: false,
        description: 'Expression resolving to array of ISO date strings to mark with a dot',
      },
      disabledDates: {
        type: 'expression',
        required: false,
        description: 'Expression resolving to array of ISO date strings to disable',
      },
      markedColor: {
        type: 'string',
        required: false,
        defaultValue: '#F59E0B',
        description: 'Dot color for marked dates',
      },
      showAvailability: {
        type: 'boolean',
        required: false,
        description: 'Enable availability dot indicators on date cells',
      },
      availabilityData: {
        type: 'expression',
        required: false,
        description: 'Expression resolving to availability object keyed by ISO date (showWhen: showAvailability=true)',
      },
      availableColor: {
        type: 'string',
        required: false,
        defaultValue: '#10B981',
        description: 'Dot color for available dates (showWhen: showAvailability=true)',
      },
      fewLeftColor: {
        type: 'string',
        required: false,
        defaultValue: '#F59E0B',
        description: 'Dot color for few-left dates (showWhen: showAvailability=true)',
      },
      bookedColor: {
        type: 'string',
        required: false,
        defaultValue: '#EF4444',
        description: 'Dot color for booked dates (showWhen: showAvailability=true)',
      },
      showTimeSlots: {
        type: 'boolean',
        required: false,
        description: 'Show time slot picker below calendar when a date is selected',
      },
      timeSlots: {
        type: 'expression',
        required: false,
        description: 'Expression resolving to array of time slot objects (showWhen: showTimeSlots=true)',
      },
      timeSlotsTitle: {
        type: 'string',
        required: false,
        defaultValue: 'Available times',
        description: 'Title text for time slots section (showWhen: showTimeSlots=true)',
      },
      slotColumns: {
        type: 'number',
        required: false,
        defaultValue: 3,
        description: 'Number of columns in time slot grid (showWhen: showTimeSlots=true)',
      },
      slotHeight: {
        type: 'number',
        required: false,
        defaultValue: 40,
        description: 'Height of each slot chip in pixels (showWhen: showTimeSlots=true)',
      },
      slotGap: {
        type: 'number',
        required: false,
        defaultValue: 8,
        description: 'Gap between slot chips in pixels (showWhen: showTimeSlots=true)',
      },
      slotFontSize: {
        type: 'number',
        required: false,
        defaultValue: 13,
        description: 'Font size for slot label text (showWhen: showTimeSlots=true)',
      },
      slotSelectedColor: {
        type: 'string',
        required: false,
        description: 'Background color for selected time slot (showWhen: showTimeSlots=true)',
      },
      slotSelectedTextColor: {
        type: 'string',
        required: false,
        defaultValue: '#FFFFFF',
        description: 'Text color for selected time slot (showWhen: showTimeSlots=true)',
      },
      slotAvailableColor: {
        type: 'string',
        required: false,
        defaultValue: '#F3F4F6',
        description: 'Background color for available time slot (showWhen: showTimeSlots=true)',
      },
      slotAvailableTextColor: {
        type: 'string',
        required: false,
        description: 'Text color for available time slot (showWhen: showTimeSlots=true)',
      },
      slotUnavailableColor: {
        type: 'string',
        required: false,
        defaultValue: '#E5E7EB',
        description: 'Background color for unavailable time slot (showWhen: showTimeSlots=true)',
      },
      slotUnavailableTextColor: {
        type: 'string',
        required: false,
        defaultValue: '#9CA3AF',
        description: 'Text color for unavailable time slot (showWhen: showTimeSlots=true)',
      },
      slotBorderRadius: {
        type: 'number',
        required: false,
        defaultValue: 8,
        description: 'Border radius for slot chips (showWhen: showTimeSlots=true)',
      },
      slotEmptyMessage: {
        type: 'string',
        required: false,
        defaultValue: 'No slots available',
        description: 'Message when no time slots are available (showWhen: showTimeSlots=true)',
      },
      slotLoadingStyle: {
        type: 'string',
        required: false,
        defaultValue: 'spinner',
        enum: ['spinner', 'skeleton', 'dots'],
        description: 'Loading indicator style when slots are being fetched (showWhen: showTimeSlots=true)',
      },
      slotLoadingColor: {
        type: 'string',
        required: false,
        description: 'Loading indicator color (showWhen: showTimeSlots=true)',
      },
      slotLoadingText: {
        type: 'string',
        required: false,
        defaultValue: 'Loading available times...',
        description: 'Text shown during slot loading (showWhen: showTimeSlots=true)',
      },
    },
    children: true,
    events: ['onChange', 'onMonthChange', 'onSlotSelect'],
    dataBindable: true,
    styles: [
      'padding', 'margin', 'marginTop', 'marginBottom',
      'backgroundColor', 'borderRadius', 'borderWidth', 'borderColor',
      'width', 'maxWidth', 'alignSelf', 'opacity',
    ],
  },

  time_slot: {
    type: 'time_slot',
    category: 'display',
    description: 'Template for time slot chip content inside calendar',
    props: {
      slotVariable: {
        type: 'string',
        required: false,
        defaultValue: 'slot',
        description: 'Variable name for slot expressions',
      },
      timeField: {
        type: 'string',
        required: false,
        defaultValue: 'time',
        description: 'API field name for time value',
      },
      availableField: {
        type: 'string',
        required: false,
        defaultValue: 'available',
        description: 'API field for availability (boolean or number > 0)',
      },
      labelField: {
        type: 'string',
        required: false,
        defaultValue: 'label',
        description: 'API field for display label',
      },
    },
    children: true,
    events: [],
    dataBindable: false,
    styles: [],
  },

  tab_pane: {
    type: 'tab_pane',
    category: 'layout',
    description: 'Individual tab content panel (child of bottom_tab_navigator or top_tab_navigator)',
    props: {
      label: {
        type: 'string',
        required: true,
        description: 'Tab title text displayed in the tab bar',
      },
      icon: {
        type: 'string',
        required: false,
        description: 'Icon name from icon registry',
      },
      badge: {
        type: 'string',
        required: false,
        description: 'Badge count displayed on the tab (supports expressions)',
      },
    },
    children: true,
    events: [],
    dataBindable: false,
    styles: ['padding', 'margin', 'backgroundColor', 'flex', 'opacity'],
  },
};

/**
 * Retrieve the specification for a single component type.
 * Returns undefined if the type is not registered.
 */
export function getComponentSpec(type: string): ComponentSpec | undefined {
  return COMPONENT_SPECS[type];
}

/**
 * Retrieve all component specifications as an array.
 */
export function getAllComponentSpecs(): ComponentSpec[] {
  return Object.values(COMPONENT_SPECS);
}
