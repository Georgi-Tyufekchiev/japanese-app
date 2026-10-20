// Metro resolves bundled binary assets to a numeric asset module id.
declare module '*.db' {
  const assetModuleId: number;
  export default assetModuleId;
}
