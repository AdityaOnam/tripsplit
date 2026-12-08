/** Every section with a "try the demo" button gets the same handler and loading state from the page. */
export type DemoProps = {
  onDemo: () => void;
  demoLoading: boolean;
};
