import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const buttonVariants = cva(
  "group/button inline-flex cursor-pointer shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-2 border-[#0A5BD9] bg-[linear-gradient(180deg,#2a70f0_0%,#0a5bd9_100%)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-105 active:brightness-95",

        csv: "border-2 border-[#12803f] bg-[linear-gradient(180deg,#2fb865_0%,#16934a_100%)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-105 active:brightness-95",

        destructive:
          "border-2 border-[#b91c1c] bg-[linear-gradient(180deg,#ef5350_0%,#d92d2d_100%)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-105 active:brightness-95 focus-visible:ring-destructive/30",

        secondary:
          "border border-border bg-secondary bg-linear-to-b from-white/40 to-transparent text-secondary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] hover:brightness-95 active:brightness-90 aria-expanded:bg-secondary aria-expanded:text-secondary-foreground dark:from-white/10 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",

        outline:
          "border-border bg-background bg-linear-to-b from-background to-muted/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] hover:brightness-97 hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:from-input/30 dark:to-input/10 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] dark:hover:brightness-125",

        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",

        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 px-2.5 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
        lg: "h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-9",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

type ButtonProps = ButtonPrimitive.Props & VariantProps<typeof buttonVariants>;

export { Button, buttonVariants };
export type { ButtonProps };
