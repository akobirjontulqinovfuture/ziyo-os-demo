"use client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Centered dialog on desktop, tactile bottom sheet with drag handle on phones (thumb reach). */
export function SheetDialog({ title, description, onClose, children, wide }: { title: string; description?: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent
        className={cn(
          "max-h-[92dvh] gap-0 overflow-y-auto rounded-2xl p-0 sm:max-w-[480px]",
          wide && "sm:max-w-[620px]",
          "max-sm:sheet-up max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-[24px] max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]",
        )}
      >
        <DialogHeader className="sticky top-0 z-10 border-b bg-popover/95 px-5 pt-3 pb-4 backdrop-blur-md sm:pt-5">
          <span aria-hidden className="mx-auto mb-2.5 block h-1 w-10 rounded-full bg-foreground/15 sm:hidden" />
          <DialogTitle className="font-heading text-lg font-extrabold tracking-[-0.02em]">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="px-5 pt-4 pb-6">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
