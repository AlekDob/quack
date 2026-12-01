// Adapted from Alek Notes, src/components/DetailsPanel.tsx
import { useGT } from "gt-react";
import { useState, type FormEvent, type ReactNode } from "react";

import { hostOf, humanTitleFromUrl } from "../lib/links.ts";
import { asSupertag, SUPERTAGS, TYPE_PRIORITY } from "../lib/records.ts";

interface Props {
  readonly props: Readonly<Record<string, string>>;
  readonly onSet: (key: string, value: string) => void;
  readonly folder: string;
  readonly folders: readonly string[];
  readonly onMove: (folder: string) => void;
  readonly onClose: () => void;
}

const NEW_FOLDER = "\u0000new";

// tags = topics: edited from the topic row under the title; agenti = the "Read by" control.
const FIXED = new Set(["tipo", "ambito", "tags", "agenti"]);

/** Details on request: type (supertag), scope and the record's fields, always editable. */
export function DetailsPanel({ props, onSet, folder, folders, onMove, onClose }: Props) {
  const gt = useGT();
  const type = asSupertag(props.tipo);
  const suggested: string[] = type ? [...SUPERTAGS[type].fields] : [];
  const keys = [...new Set([...suggested, ...Object.keys(props).filter((key) => !FIXED.has(key))])];
  const pickFolder = (value: string) => {
    if (value !== NEW_FOLDER) return onMove(value);
    const name = window.prompt(gt("Name of the new folder"))?.trim();
    if (name) onMove(name);
  };
  return (
    <section data-n="panel" aria-label={gt("Details", { $context: "a note's properties panel" })}>
      <div data-n="panel-head">
        <span data-n="panel-title">{gt("Details", { $context: "a note's properties panel" })}</span>
        <button type="button" data-n="btn-text" onClick={onClose}>
          {gt("Close")}
        </button>
      </div>
      <dl data-n="props">
        <PropRow label={gt("Type", { $context: "a note's supertag" })}>
          <select
            value={type ?? ""}
            onChange={(event) => onSet("tipo", event.target.value)}
            aria-label={gt("Type", { $context: "a note's supertag" })}
          >
            <option value="">{gt("Plain note")}</option>
            {TYPE_PRIORITY.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </PropRow>
        <PropRow label={gt("Scope", { $context: "personal or team note" })}>
          <select
            value={props.ambito === "team" ? "team" : "personale"}
            onChange={(event) => onSet("ambito", event.target.value)}
            aria-label={gt("Scope", { $context: "personal or team note" })}
          >
            <option value="personale">{gt("Personal")}</option>
            <option value="team">{gt("Team (not shared)")}</option>
          </select>
        </PropRow>
        <PropRow label={gt("Folder")}>
          <select
            value={folder}
            aria-label={gt("Folder")}
            onChange={(event) => pickFolder(event.target.value)}
          >
            <option value="">{gt("Root", { $context: "the vault's top folder" })}</option>
            {[...new Set([...folders, folder].filter(Boolean))].map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
            <option value={NEW_FOLDER}>{gt("New folder…")}</option>
          </select>
        </PropRow>
        {keys.map((key) => (
          <PropRow key={key} label={key}>
            <input
              key={props[key] ?? ""}
              defaultValue={props[key] ?? ""}
              placeholder="-"
              aria-label={key}
              onBlur={(event) => {
                if (event.target.value !== (props[key] ?? "")) onSet(key, event.target.value);
              }}
            />
            {key === "url" && props.url && /^https?:/.test(props.url) && (
              <a data-n="prop-link" href={props.url} target="_blank" rel="noopener noreferrer">
                {humanTitleFromUrl(props.url)} · {hostOf(props.url)}
              </a>
            )}
          </PropRow>
        ))}
      </dl>
      <AddProp onAdd={onSet} />
    </section>
  );
}

function PropRow({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div data-n="prop">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function AddProp({ onAdd }: { readonly onAdd: (key: string, value: string) => void }) {
  const gt = useGT();
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = key
      .trim()
      .toLowerCase()
      .replace(/[^a-zà-ÿ0-9_-]/g, "");
    if (!name || !value.trim()) return;
    onAdd(name, value);
    setKey("");
    setValue("");
  };
  return (
    <form data-n="add-prop" onSubmit={submit}>
      <input
        value={key}
        onChange={(event) => setKey(event.target.value)}
        placeholder={gt("field", { $context: "name of a note property" })}
        aria-label={gt("Field name")}
      />
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={gt("value", { $context: "value of a note property" })}
        aria-label={gt("Field value")}
      />
      <button type="submit" data-n="btn-text">
        {gt("Add", { $context: "adds a property to a note" })}
      </button>
    </form>
  );
}
