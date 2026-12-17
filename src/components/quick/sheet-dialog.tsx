"use client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Centered dialog on desktop, bottom sheet on phones (thumb reach). */
export function SheetDialog({ title, description, onClose, children, wide }: { title: string; description?: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent
        className={cn(
          "max-h-[92dvh] gap-0 overflow-y-auto rounded-2xl p-0 sm:max-w-[480px]",
          wide && "sm:max-w-[620px]",
          "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]",
        )}
      >
        <DialogHeader className="sticky top-0 z-10 border-b bg-popover px-5 pt-5 pb-4">
          <DialogTitle className="font-heading text-lg font-extrabold tracking-[-0.02em]">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="px-5 pt-4 pb-5">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
