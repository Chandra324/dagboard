// The modules with no types of their own that ui-core imports, as the single-user app declares them:
// the package checks ui-core's files with its own tsconfig, which doesn't include ui-core's declarations.
declare module 'html2pdf.js/src/index.js' {
  export { default } from 'html2pdf.js';
}
