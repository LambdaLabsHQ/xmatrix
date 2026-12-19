/** Split a view at its first render and preserve its pending placeholder,
 *  rendering synchronously with zero Suspense pass once preloaded. */
import { Suspense, lazy, useRef, useSyncExternalStore, type ComponentType } from "react";

type Loaded<Props> = ComponentType<Props> | { default: ComponentType<Props> };

export type DynamicComponent<Props extends object> = ComponentType<Props> & {
  preload: () => Promise<ComponentType<Props>>;
};

function unwrapLoaded<Props extends object>(loaded: Loaded<Props>): ComponentType<Props> {
  return typeof loaded === "object" && loaded !== null && "default" in loaded
    ? loaded.default
    : (loaded as ComponentType<Props>);
}

export interface ModulePreloader<T> {
  readonly current: () => T | null;
  readonly preload: () => Promise<T>;
}

/** Preloads an immutable code chunk once and exposes its resolved export synchronously. */
export function createModulePreloader<T>(load: () => Promise<T>): ModulePreloader<T> {
  let resolved: T | null = null;
  let pending: Promise<T> | null = null;
  return {
    current: () => resolved,
    preload: () => {
      if (!pending) {
        pending = load().then(
          (value) => {
            resolved = value;
            return value;
          },
          (error: unknown) => {
            pending = null;
            throw error;
          },
        );
      }
      return pending;
    },
  };
}

export default function dynamic<Props extends object>(
  load: () => Promise<Loaded<Props>>,
  options: {
    ssr?: boolean;
    loading?: () => React.ReactNode;
    initialResolved?: () => ComponentType<Props> | null;
  } = {},
): DynamicComponent<Props> {
  let Resolved: ComponentType<Props> | null = options.initialResolved?.() ?? null;
  let pending: Promise<ComponentType<Props>> | null = null;
  const preload = () => {
    if (!pending) {
      pending = load().then(
        (mod) => {
          const component = unwrapLoaded(mod);
          Resolved = component;
          return component;
        },
        (error: unknown) => {
          pending = null;
          throw error;
        },
      );
    }
    return pending;
  };
  const Lazy = lazy(async () => ({ default: await preload() }));
  const Loading = options.loading;
  const Dynamic = function Dynamic(props: Props) {
    const ready = useSyncExternalStore(subscribe, loaded, server);
    const modeRef = useRef<"sync" | "lazy" | null>(null);
    if (options.ssr === false && !ready) return Loading ? <Loading /> : null;
    const Component = Resolved ?? options.initialResolved?.() ?? null;
    if (modeRef.current === null) {
      modeRef.current = Component !== null ? "sync" : "lazy";
    }
    if (modeRef.current === "sync" && Component !== null) {
      Resolved = Component;
      return <Component {...(props as Props & React.JSX.IntrinsicAttributes)} />;
    }
    return <Suspense fallback={Loading ? <Loading /> : null}><Lazy {...(props as Props & React.JSX.IntrinsicAttributes)} /></Suspense>;
  } as DynamicComponent<Props>;
  Dynamic.preload = preload;
  return Dynamic;
}

const subscribe = () => () => {};
const loaded = () => true;
const server = () => false;
