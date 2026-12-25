import {
  createElement,
  lazy,
  type ComponentProps,
  type ComponentType,
} from 'react';

export type PreloadableComponent<P> = ComponentType<P> & {
  preload: () => Promise<void>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithPreload<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
): PreloadableComponent<ComponentProps<T>> {
  let Resolved: T | null = null;
  let pending: Promise<void> | null = null;

  const LazyInner = lazy(async () => {
    const mod = await loader();
    Resolved = mod.default;
    return mod;
  });

  function PreloadableWrapper(props: ComponentProps<T>) {
    if (Resolved) {
      return createElement(Resolved, props);
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return createElement(LazyInner as ComponentType<any>, props);
  }

  PreloadableWrapper.preload = () => {
    if (Resolved) {
      return Promise.resolve();
    }
    if (!pending) {
      pending = loader().then((mod) => {
        Resolved = mod.default;
      });
    }
    return pending;
  };

  return PreloadableWrapper;
}
