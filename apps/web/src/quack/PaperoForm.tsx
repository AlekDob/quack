import { T, useGT } from "gt-react";
import { useState, type ReactNode } from "react";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Textarea } from "~/components/ui/textarea";
import { DuckPicker } from "./DuckPicker";

export interface PaperoFormValues {
  readonly name: string;
  readonly instructions: string;
  readonly duck: string;
}

/** Name, role and duck of a Papero: the same form creates one and edits one. */
export function PaperoForm({
  initial,
  submitLabel,
  onSubmit,
  extraActions,
}: {
  initial: PaperoFormValues;
  submitLabel: ReactNode;
  onSubmit: (values: PaperoFormValues) => Promise<void>;
  extraActions?: ReactNode;
}) {
  const gt = useGT();
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<PaperoFormValues>) => setValues({ ...values, ...patch });
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    await onSubmit({ ...values, name: values.name.trim() });
    setSaving(false);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label={<T>Name</T>}>
        <Input
          value={values.name}
          onChange={(event) => set({ name: event.target.value })}
          placeholder={gt("For example: Lino")}
          maxLength={80}
        />
      </Field>
      <Field label={<T>What it does</T>}>
        <Textarea
          value={values.instructions}
          onChange={(event) => set({ instructions: event.target.value })}
          placeholder={gt("For example: you help me answer emails, short and friendly.")}
          rows={5}
        />
      </Field>
      <Field label={<T>Duck</T>} group>
        <DuckPicker value={values.duck} onChange={(duck) => set({ duck })} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving || values.name.trim() === ""}>
          {submitLabel}
        </Button>
        {extraActions}
      </div>
    </form>
  );
}

// A group (the duck grid) is a div: a label would forward its clicks to the first duck.
function Field({
  label,
  group = false,
  children,
}: {
  label: ReactNode;
  group?: boolean;
  children: ReactNode;
}) {
  const Wrapper = group ? "div" : "label";
  return (
    <Wrapper className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </Wrapper>
  );
}
