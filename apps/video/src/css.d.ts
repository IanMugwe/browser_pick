// CSS imports from the desktop app's components (Remotion bundles them).
declare module "*.module.css" {
  const classes: Readonly<Record<string, string>>;
  export default classes;
}
declare module "*.css";
