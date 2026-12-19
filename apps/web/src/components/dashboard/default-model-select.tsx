"use client";

import { useState } from "react";
import { GlassSelect, type GlassSelectOption } from "@/components/ui/glass-select";

/** The menu entry that reveals a field for a model the menu does not list. */
const OTHER_MODEL = "__other_model__";

/** A registration's Default model as a menu: the harness default, the models
 * it offers, and "Other model…" for a name the menu does not list. Associate
 * its trigger with the field's label via `id` or `aria-label` so the menu and
 * the optional custom-model input stay independently labeled. */
export function DefaultModelSelect({
  id,
  value,
  choices,
  disabled,
  className,
  inputClassName,
  onChange,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: {
  id?: string;
  value: string;
  choices: ReadonlyArray<{ model: string; description?: string }>;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
  onChange: (model: string) => void;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  const [other, setOther] = useState(false);
  const selected = value.trim();
  const listed = !selected || choices.some((choice) => choice.model === selected);
  const typing = other || !listed;
  const options: GlassSelectOption[] = [
    { value: "", label: "Harness default" },
    ...choices.map((choice) => ({
      value: choice.model,
      label: choice.model,
      ...(choice.description ? { title: choice.description } : {}),
    })),
    { value: OTHER_MODEL, label: "Other model…" },
  ];
  const activeDescription = choices.find((choice) => choice.model === selected)?.description || undefined;
  return (
    <div className="grid min-w-0 gap-1.5">
      <GlassSelect
        id={id}
        value={typing ? OTHER_MODEL : selected}
        options={options}
        disabled={disabled}
        title={activeDescription}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onChange={(next) => {
          const picked = next === OTHER_MODEL;
          setOther(picked);
          if (!picked) onChange(next);
        }}
        className={className}
      />
      {typing && (
        <input
          value={value}
          disabled={disabled}
          autoFocus={other}
          aria-label="Model name"
          placeholder="Model name"
          onChange={(event) => onChange(event.target.value)}
          className={inputClassName ?? className}
        />
      )}
    </div>
  );
}
