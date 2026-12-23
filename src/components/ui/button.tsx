import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Variant = "primary" | "coral" | "lime" | "ghost" | "outline";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 font-display font-bold tracking-tight " +
  "rounded-2xl border-2 border-transparent transition-transform duration-150 ease-[var(--ease-bounce)] " +
  "active:translate-y-1 active:shadow-none " +
  "disabled:opacity-50 disabled:pointer-events-none select-none";

const variants: Record<Variant, string> = {
  primary: "bg-grape text-paper shadow-pop hover:-translate-y-0.5",
  coral: "bg-coral [--side:color-mix(in_oklab,var(--color-coral),black_35%)] text-[#16130f] shadow-pop hover:-translate-y-0.5",
  lime: "bg-lime [--side:color-mix(in_oklab,var(--color-lime),black_35%)] text-[#1f1036] shadow-pop hover:-translate-y-0.5",
  outline: "border-edge bg-paper text-ink shadow-pop hover:-translate-y-0.5",
  ghost: "border-transparent bg-transparent text-ink hover:bg-ink/5",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-5 text-base",
  lg: "h-14 px-7 text-lg",
};

type CommonProps = {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: React.ReactNode;
};

type ButtonAsButton = CommonProps &
  React.ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };

type ButtonAsLink = CommonProps &
  Omit<React.ComponentProps<typeof Link>, "className"> & { href: string };

export function Button(props: ButtonAsButton | ButtonAsLink) {
  const {
    variant = "primary",
    size = "md",
    className,
    children,
    ...rest
  } = props;
  const classes = cn(base, variants[variant], sizes[size], className);

  if ("href" in props && props.href !== undefined) {
    return (
      <Link
        className={classes}
        {...(rest as React.ComponentProps<typeof Link>)}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      className={classes}
      {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)}
    >
      {children}
    </button>
  );
}
