import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Image',
  icon: 'mi:image',
  inputs: [
    {
      name: '',
      type: 'bytes',
      container: 'scalar',
    },
  ],
  outputs: [],
  settings: [
    {
      name: 'CSS',
      type: 'css',
      container: 'scalar',
      value: '',
      info: {
        description: 'The CSS overrides to apply to the Viz Brick.',
      },
    },
    {
      name: 'Image Fit',
      type: 'select',
      container: 'scalar',
      value: 'contain',
      info: {
        description: 'The CSS object-fit property.',
        citations: [
          {
            sourceName: 'MDN Web Docs - object-fit',
            sourceUrl:
              'https://developer.mozilla.org/en-US/docs/Web/CSS/object-fit',
          },
        ],
      },
      options: [
        { label: 'Contain', value: 'contain' },
        { label: 'Cover', value: 'cover' },
        { label: 'Fill', value: 'fill' },
        { label: 'None', value: 'none' },
        { label: 'Scale-down', value: 'scale-down' },
      ],
    },
    {
      name: 'Image Width',
      type: 'str',
      container: 'scalar',
      value: '100%',
      // a CSS size, such as 100px, 50% or auto, in any case, or none
      schema: {
        type: ['string', 'null'],
        pattern:
          '^$|^(?:-?\\d*\\.?\\d+)([pP][xX]|[eE][mM]|[rR][eE][mM]|[vV][wW]|[vV][hH]|%)?$|^([aA][uU][tT][oO]|[iI][nN][hH][eE][rR][iI][tT]|[iI][nN][iI][tT][iI][aA][lL]|[uU][nN][sS][eE][tT])$',
        errorMessage: 'Invalid CSS size unit',
      },
      info: {
        description:
          'The CSS width property of the image. Must be a valid CSS size unit. Example: 100px, 50%, auto, inherit, etc.',
        citations: [
          {
            sourceName: 'W3Schools - CSS Units',
            sourceUrl: 'https://www.w3schools.com/cssref/css_units.php',
          },
        ],
      },
    },
    {
      name: 'Image Height',
      type: 'str',
      container: 'scalar',
      value: '100%',
      // a CSS size, such as 100px, 50% or auto, in any case
      schema: {
        type: 'string',
        pattern:
          '^(?:-?\\d*\\.?\\d+)([pP][xX]|[eE][mM]|[rR][eE][mM]|[vV][wW]|[vV][hH]|%)?$|^([aA][uU][tT][oO]|[iI][nN][hH][eE][rR][iI][tT]|[iI][nN][iI][tT][iI][aA][lL]|[uU][nN][sS][eE][tT])$',
        errorMessage: 'Invalid CSS size unit',
      },
      info: {
        description:
          'The CSS height property of the image. Must be a valid CSS size unit. Example: 100px, 50%, auto, inherit, etc.',
        citations: [
          {
            sourceName: 'W3Schools - CSS Units',
            sourceUrl: 'https://www.w3schools.com/cssref/css_units.php',
          },
        ],
      },
    },
  ],
  layout: {
    col: 0,
    row: 0,
    h: 2,
    w: 2,
  },
} as const);
export default config;
export type ImageVizWidgetProps = WidgetProps<typeof config>;
