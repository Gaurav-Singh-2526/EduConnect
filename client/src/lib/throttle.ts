export interface ThrottledFunction<TArgs extends readonly unknown[]> {
  (...args: TArgs): void;
  cancel: () => void;
}

/**
 * Leading + trailing throttle: executes at most once every `waitMs`,
 * while guaranteeing the final call arguments are always emitted.
 */
export function throttle<TArgs extends readonly unknown[]>(
  fn: (...args: TArgs) => void,
  waitMs: number
): ThrottledFunction<TArgs> {
  let lastInvokeTime = 0;
  let trailingTimer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: TArgs | null = null;

  const invoke = (args: TArgs): void => {
    lastInvokeTime = Date.now();
    lastArgs = null;
    fn(...args);
  };

  const throttled = (...args: TArgs): void => {
    const now = Date.now();
    const elapsed = now - lastInvokeTime;
    const remaining = waitMs - elapsed;

    lastArgs = args;

    if (remaining <= 0 || remaining > waitMs) {
      if (trailingTimer) {
        clearTimeout(trailingTimer);
        trailingTimer = null;
      }
      invoke(args);
      return;
    }

    if (!trailingTimer) {
      trailingTimer = setTimeout(() => {
        trailingTimer = null;
        if (lastArgs) {
          invoke(lastArgs);
        }
      }, remaining);
    }
  };

  throttled.cancel = (): void => {
    if (trailingTimer) {
      clearTimeout(trailingTimer);
      trailingTimer = null;
    }
    lastArgs = null;
  };

  return throttled;
}
