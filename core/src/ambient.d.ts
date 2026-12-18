declare const __DEBUG__: boolean;
declare const __PROBLEM_REPORT_ENABLED__: boolean;

declare module "*.css" {
  const content: string;
  export default content;
}

declare module "*.html" {
  const content: string;
  export default content;
}
