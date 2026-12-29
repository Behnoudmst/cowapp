"use client"

import { Toast } from "@base-ui/react/toast"

const toast = Toast.createToastManager()

function ToastList() {
  const { toasts } = Toast.useToastManager()
  return toasts.map((item) => (
    <Toast.Root
      key={item.id}
      toast={item}
      data-slot="toast"
      className="absolute inset-x-0 bottom-0 mx-auto w-fit max-w-full translate-x-(--toast-swipe-movement-x) translate-y-(--toast-swipe-movement-y) rounded-xl border bg-popover px-4 py-3 text-sm wrap-anywhere text-popover-foreground shadow-lg transition-opacity duration-200 select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-ending-style:opacity-0 data-limited:opacity-0 data-starting-style:opacity-0"
    >
      <Toast.Content>
        <Toast.Title render={<p />} className="font-medium" />
      </Toast.Content>
    </Toast.Root>
  ))
}

/** Shows one toast at a time, above the floating buttons. */
function Toaster() {
  return (
    <Toast.Provider toastManager={toast} limit={1}>
      <Toast.Portal>
        <Toast.Viewport
          data-slot="toast-viewport"
          className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-sm"
        >
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  )
}

export { Toaster, toast }
