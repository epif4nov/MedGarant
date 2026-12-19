declare module "react-dom/client" {
  export function createRoot(node: Element): {
    render: (x: React.ReactNode) => void;
  };
}
declare module "*.css";
