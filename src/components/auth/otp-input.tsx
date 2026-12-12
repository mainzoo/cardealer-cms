"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type ClipboardEvent,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const OTP_LENGTH = 6;

export interface OneTimePasswordInputHandle {
  focus: () => void;
}

interface OneTimePasswordInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean | undefined;
  invalid?: boolean | undefined;
  id?: string | undefined;
}

const splitDigits = (value: string) =>
  Array.from({ length: OTP_LENGTH }, (_, index) => value[index] ?? "");

export const OneTimePasswordInput = forwardRef<
  OneTimePasswordInputHandle,
  OneTimePasswordInputProps
>(function OneTimePasswordInput(
  { value, onChange, disabled = false, invalid = false, id = "otp-code" },
  ref,
) {
  const t = useTranslations("Auth.challenge");
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  const digits = splitDigits(value);

  const focusInput = (index: number) => {
    const bounded = Math.min(Math.max(index, 0), OTP_LENGTH - 1);
    const input = inputsRef.current[bounded];
    input?.focus();
    input?.select();
  };

  useImperativeHandle(ref, () => ({ focus: () => focusInput(0) }), []);

  /**
   * Red de seguridad: si el valor llega con caracteres no numéricos o más de 6
   * dígitos (autocompletado del navegador, `reset` con datos viejos, etc.), se
   * normaliza para que las casillas nunca muestren un código inválido.
   */
  useEffect(() => {
    const sanitized = value.replace(/\D/g, "").slice(0, OTP_LENGTH);

    if (sanitized !== value) {
      onChange(sanitized);
    }
  }, [value, onChange]);

  const applyDigits = (next: string[]) => {
    onChange(next.join("").slice(0, OTP_LENGTH));
  };

  const handleChange =
    (index: number) => (event: ChangeEvent<HTMLInputElement>) => {
      const raw = event.target.value.replace(/\D/g, "");

      if (!raw) {
        const next = splitDigits(value);
        next[index] = "";
        applyDigits(next);
        return;
      }

      const next = splitDigits(value);
      raw.split("").forEach((digit, offset) => {
        const target = index + offset;
        if (target < OTP_LENGTH) next[target] = digit;
      });

      applyDigits(next);
      focusInput(index + raw.length);
    };

  const handleKeyDown =
    (index: number) => (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Backspace") {
        event.preventDefault();
        const next = splitDigits(value);

        if (next[index]) {
          next[index] = "";
          applyDigits(next);
          return;
        }

        if (index > 0) {
          next[index - 1] = "";
          applyDigits(next);
          focusInput(index - 1);
        }
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        focusInput(index - 1);
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        focusInput(index + 1);
      }
    };

  const handlePaste =
    (index: number) => (event: ClipboardEvent<HTMLInputElement>) => {
      const pasted = event.clipboardData
        .getData("text")
        .replace(/\D/g, "")
        .slice(0, OTP_LENGTH);

      if (!pasted) return;

      event.preventDefault();

      const next = splitDigits(value);
      pasted.split("").forEach((digit, offset) => {
        const target = index + offset;
        if (target < OTP_LENGTH) next[target] = digit;
      });

      applyDigits(next);

      const lastIndex = Math.min(index + pasted.length, OTP_LENGTH) - 1;
      focusInput(lastIndex);

      const form = event.currentTarget.form;

      // Se difiere el submit un tick para que react-hook-form ya tenga el
      // código pegado cuando se dispare la acción.
      if (form && lastIndex >= OTP_LENGTH - 1) {
        window.setTimeout(() => form.requestSubmit(), 0);
      }
    };

  return (
    <div
      id={id}
      role="group"
      aria-label={t("codeLabel")}
      className="flex items-center justify-center gap-2"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            inputsRef.current[index] = element;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={1}
          value={digit}
          disabled={disabled}
          aria-label={t("codeDigitLabel", { digit: index + 1 })}
          aria-invalid={invalid}
          onChange={handleChange(index)}
          onKeyDown={handleKeyDown(index)}
          onPaste={handlePaste(index)}
          onFocus={(event) => event.currentTarget.select()}
          className={cn(
            "size-12 rounded-lg border border-input bg-background text-center text-lg font-semibold text-foreground outline-none transition-colors",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
          )}
        />
      ))}
    </div>
  );
});
