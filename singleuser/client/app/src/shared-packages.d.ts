// The modules with no types of their own that the shared packages import, as studio declares them:
// the app checks the packages' files with its own tsconfig, which doesn't include their declarations.
declare module 'html2pdf.js/src/index.js' {
  export { default } from 'html2pdf.js';
}
