import { React, R, address, sites } from "./types";
import type { Preferences } from "./types";
import type { Session } from "./session";

const defaults = sites.map(([, url]) => url);
export const initialLinks = {
  bookmarks: defaults,
  pins: defaults,
  labels: Object.fromEntries(
    sites.map(([label, url]) => [url, label]),
  ) as Record<string, string>,
};

export function readLinks(p: Preferences) {
  const first = !p.pins;
  const pins = [...new Set((p.pins ?? defaults).map(address))];
  const bookmarks = [...new Set([...pins, ...p.bookmarks.map(address)])];
  return {
    bookmarks,
    pins,
    labels: first ? initialLinks.labels : (p.labels ?? {}),
  };
}

export function linkTitle(url: string, labels: Record<string, string>) {
  return labels[url] || url.slice(8).replace(/\/$/, "");
}

export function Bookmarks({
  s,
  native,
  button,
}: {
  s: Session;
  native: boolean;
  button: (
    label: string,
    action: () => void,
    primary?: boolean,
    compact?: boolean,
  ) => React.ReactNode;
}) {
  const { pins, labels, bookmarks } = s.state;
  const [manage, setManage] = R.useState(false);
  const [edit, setEdit] = R.useState<{
    original: string;
    url: string;
    label: string;
  } | null>(null);
  const Group = (native && DFL.Focusable) || "div";
  const Field = native && DFL.TextField;
  const row = {
    display: "grid",
    gridTemplateColumns: "repeat(2,minmax(0,1fr))",
    gap: 6,
  };
  const title = (url: string) => linkTitle(url, labels);
  function changePin(url: string) {
    if (pins.includes(url)) s.save({ pins: pins.filter((u) => u !== url) });
    else if (pins.length < 6) s.save({ pins: [...pins, url] });
    else
      return s.update({
        notice: "Quick launch is full. Unpin a bookmark first.",
      });
    s.update({ notice: "" });
  }
  function move(index: number, by: number) {
    const pinned = index < pins.length;
    const order = pinned ? [...pins] : [...saved];
    if (!pinned) index -= pins.length;
    const [item] = order.splice(index, 1);
    order.splice(index + by, 0, item);
    s.save(pinned ? { pins: order } : { bookmarks: [...pins, ...order] });
  }
  function finish() {
    setEdit(null);
    s.update({ notice: "" });
  }
  function save() {
    if (!edit) return;
    let url;
    try {
      url = address(edit.url);
    } catch {
      return s.update({ notice: "Enter a valid HTTPS address." });
    }
    if (edit.original !== url && bookmarks.includes(url))
      return s.update({ notice: "Address already bookmarked." });
    const names = { ...labels };
    delete names[edit.original];
    if (edit.label.trim()) names[url] = edit.label.trim().slice(0, 40);
    const replace = (u: string) => (u === edit.original ? url : u);
    s.save({
      labels: names,
      pins: pins.map(replace),
      bookmarks: bookmarks.map(replace),
    });
    finish();
  }
  function remove(url: string) {
    const names = { ...labels };
    delete names[url];
    s.save({
      labels: names,
      pins: pins.filter((u) => u !== url),
      bookmarks: bookmarks.filter((u) => u !== url),
    });
    finish();
  }
  function field(key: "label" | "url", name: string) {
    if (!edit) return null;
    const props = {
      "aria-label": name,
      value: edit[key],
      onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
        setEdit({ ...edit, [key]: e.target.value }),
    };
    return Field ? (
      <Field label={name} {...props} />
    ) : (
      <label>
        {name}
        <input style={{ width: "100%" }} {...props} />
      </label>
    );
  }
  const saved = bookmarks.filter((url) => !pins.includes(url));
  return (
    <>
      {button(manage ? "Done editing" : "Manage bookmarks", () => {
        finish();
        setManage(!manage);
      })}
      {manage && edit ? (
        <>
          {field("label", "Name")}
          {field("url", "Bookmark address")}
          <Group flow-children="horizontal" style={row}>
            {button("Save changes", save, true)}
            {button("Cancel edit", finish)}
          </Group>
          {button("Remove bookmark", () => remove(edit.original))}
        </>
      ) : manage ? (
        <>
          <strong>Quick launch · {pins.length}/6</strong>
          {[...pins, ...saved].map((url, index) => {
            const pinned = index < pins.length;
            const first = pinned ? 0 : pins.length;
            const count = pinned ? pins.length : saved.length;
            return (
              <R.Fragment key={url}>
                {index === pins.length && <strong>Other bookmarks</strong>}
                <strong style={{ overflowWrap: "anywhere" }}>
                  {pinned ? index + 1 + ". " : ""}
                  {title(url)}
                </strong>
                <Group style={row} flow-children="horizontal">
                  {button(
                    "Edit",
                    () =>
                      setEdit({ original: url, label: labels[url] ?? "", url }),
                    false,
                    true,
                  )}
                  {button(
                    pinned ? "Unpin" : "Pin",
                    () => changePin(url),
                    false,
                    true,
                  )}
                </Group>
                {count > 1 && (
                  <Group style={row} flow-children="horizontal">
                    {index > first &&
                      button(
                        "Move earlier",
                        () => move(index, -1),
                        false,
                        true,
                      )}
                    {index < first + count - 1 &&
                      button("Move later", () => move(index, 1), false, true)}
                  </Group>
                )}
              </R.Fragment>
            );
          })}
        </>
      ) : (
        saved.map((url) => (
          <Group
            flow-children="horizontal"
            key={url}
            style={{ ...row, gridTemplateColumns: "minmax(0,1fr) auto" }}
          >
            {button(title(url), () => s.open(url))}
            {button("Pin", () => changePin(url))}
          </Group>
        ))
      )}
    </>
  );
}
