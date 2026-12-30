import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "outline" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: ButtonVariant;
  fullWidth?: boolean;
}

export default function Button({
  children,
  variant = "primary",
  fullWidth = false,
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  const baseStyles =
    "inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 font-semibold transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:translate-y-0 disabled:bg-none disabled:bg-[#1a2238] disabled:text-[#8b93ab] disabled:shadow-none";

  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-[linear-gradient(135deg,#ffb199,#ff7a59)] text-[#1c1220] shadow-[0_12px_28px_rgba(255,122,89,0.28)] hover:brightness-105",
    secondary: "bg-[#1e293b] text-[var(--text)] hover:bg-[#273449]",
    outline:
      "border border-[rgba(255,122,89,0.5)] text-[var(--text)] hover:bg-[rgba(255,122,89,0.12)]",
    danger: "bg-[#e11d48] text-white hover:bg-[#f43f5e]",
  };

  return (
    <button
      type={type}
      className={`${baseStyles} ${variants[variant]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
