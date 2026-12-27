import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { useContext } from "react";
import { buttonVariants } from "@repo/ui/components/button";
import { EditorDialogContext } from "@repo/ui/components/editor-dialog";
import { Input } from "@repo/ui/components/input";

const Combobox = ComboboxPrimitive.Root;

function ComboboxTrigger({ children, ...props }: ComboboxPrimitive.Trigger.Props) {
  return (
    <ComboboxPrimitive.Trigger
      data-slot="combobox-trigger"
      className={buttonVariants({
        variant: "outline",
        className: "w-full min-w-0 justify-between font-normal",
      })}
      {...props}
    >
      <span className="min-w-0 truncate">{children}</span>
      <ChevronDownIcon aria-hidden="true" className="text-muted-foreground" />
    </ComboboxPrimitive.Trigger>
  );
}

function ComboboxInput({
  showTrigger = true,
  ...props
}: ComboboxPrimitive.Input.Props & { showTrigger?: boolean }) {
  if (!showTrigger) return <ComboboxPrimitive.Input render={<Input />} {...props} />;

  return (
    <ComboboxPrimitive.InputGroup className="relative min-w-0">
      <ComboboxPrimitive.Input render={<Input className="pr-12" />} {...props} />
      <ComboboxPrimitive.Trigger
        data-slot="combobox-trigger"
        aria-label="Show options"
        className="absolute inset-y-0 end-0 flex w-10 items-center justify-center rounded-e-lg text-muted-foreground enabled:hover:text-foreground [&_svg]:pointer-events-none [&_svg]:size-4"
      >
        <ChevronDownIcon aria-hidden="true" />
      </ComboboxPrimitive.Trigger>
    </ComboboxPrimitive.InputGroup>
  );
}

function ComboboxContent({ children }: ComboboxPrimitive.Popup.Props) {
  const editor = useContext(EditorDialogContext);
  return (
    <ComboboxPrimitive.Portal container={editor ?? undefined}>
      <ComboboxPrimitive.Positioner
        sideOffset={4}
        align="start"
        positionMethod="fixed"
        className="isolate z-50"
      >
        <ComboboxPrimitive.Popup
          data-slot="combobox-content"
          className="flex max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) origin-(--transform-origin) flex-col overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
        >
          {children}
        </ComboboxPrimitive.Popup>
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
}

function ComboboxList({ children }: ComboboxPrimitive.List.Props) {
  return (
    <ComboboxPrimitive.List
      data-slot="combobox-list"
      className="max-h-[min(18rem,var(--available-height))] scroll-py-1 overflow-y-auto overscroll-contain p-1 data-empty:p-0"
    >
      {children}
    </ComboboxPrimitive.List>
  );
}

function ComboboxItem({ children, ...props }: ComboboxPrimitive.Item.Props) {
  return (
    <ComboboxPrimitive.Item
      data-slot="combobox-item"
      className="relative flex w-full cursor-default items-center gap-2 rounded-md py-1 pr-8 pl-1.5 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50"
      {...props}
    >
      <span className="min-w-0 flex-1 wrap-anywhere">{children}</span>
      <ComboboxPrimitive.ItemIndicator className="pointer-events-none absolute end-2 flex size-4 items-center justify-center">
        <CheckIcon aria-hidden="true" />
      </ComboboxPrimitive.ItemIndicator>
    </ComboboxPrimitive.Item>
  );
}

function ComboboxEmpty({ children }: ComboboxPrimitive.Empty.Props) {
  return (
    <ComboboxPrimitive.Empty
      data-slot="combobox-empty"
      className="text-sm text-muted-foreground not-empty:px-3 not-empty:py-2"
    >
      {children}
    </ComboboxPrimitive.Empty>
  );
}

export {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
};
