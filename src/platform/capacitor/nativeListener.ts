// ─── ثبت امن listener بومی Capacitor با مدیریت race ثبت/حذف ────────────────────
// addListener در Capacitor یک Promise برمی‌گرداند. اگر فراخواننده قبل از resolve شدن آن
// unsubscribe کند ( مثل React StrictMode که effect را فوراً پاک می‌کند )، listenerای که
// دیرتر ثبت می‌شود باید همان لحظه حذف شود؛ وگرنه نشتی می‌کند و handler چند بار اجرا می‌شود.

export interface ListenerHandle {
  remove(): Promise<void>
}

/** امضای addListener پلاگین‌ها؛ listener می‌تواند آرگومان بگیرد ( appStateChange ) یا نگیرد ( backButton ) */
export type ListenerFn<TEvent> = [TEvent] extends [void] ? () => void : (event: TEvent) => void

export interface AddListener<TEvent> {
  (listener: ListenerFn<TEvent>): Promise<ListenerHandle>
}

/**
 * listener را ثبت می‌کند و یک unsubscriber هم‌زمان ( sync ) برمی‌گرداند.
 * - اگر unsubscribe قبل از تکمیل ثبت صدا زده شود، listener به‌محض ثبت حذف می‌شود.
 * - اگر ثبت با خطا شکست بخورد، خطا به logger می‌رود و unsubscriber بی‌اثر می‌ماند.
 * - unsubscribe چندباره امن است.
 */
export function subscribeNative<TEvent>(
  addListener: AddListener<TEvent>,
  handler: ListenerFn<TEvent>,
  onError?: (e: unknown) => void,
): () => void {
  let unsubscribed = false
  let handle: ListenerHandle | null = null

  const wrapped = ((event?: TEvent) => {
    if (!unsubscribed) (handler as (e?: TEvent) => void)(event)
  }) as ListenerFn<TEvent>

  addListener(wrapped)
    .then((h) => {
      handle = h
      // در فاصله‌ی ثبت تا resolve، unsubscribe صدا زده شده: همین حالا حذف کن
      if (unsubscribed) return h.remove()
    })
    .catch((e) => {
      onError?.(e)
    })

  return () => {
    if (unsubscribed) return
    unsubscribed = true
    if (handle) void handle.remove().catch((e) => onError?.(e))
  }
}
