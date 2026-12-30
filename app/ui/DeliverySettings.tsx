import { type Config } from "@/lib/market";
const all = [0, 1, 2, 3, 4, 5, 6];
function Days({
  value,
  onChange,
}: {
  value: number[];
  onChange: (n: number[]) => void;
}) {
  return (
    <div className="week">
      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day, i) => (
        <label key={day}>
          <input
            type="checkbox"
            checked={value.includes(i)}
            onChange={(e) =>
              onChange(
                e.target.checked ? [...value, i] : value.filter((v) => v !== i),
              )
            }
          />
          {day}
        </label>
      ))}
    </div>
  );
}
export function DeliverySettings({
  s,
  set,
}: {
  s: Config;
  set: (next: Config) => void;
}) {
  const ranges = s.ranges || [],
    zones = s.zones;
  const c: NonNullable<Config["schedule"]> = s.schedule ?? {
    enabled: false,
    same: false,
    next: false,
    future: false,
    days: 0,
    preparation: 0,
    cutoff: "00:00",
    weekdays: all,
    blocked: [],
    slots: [],
  };
  const update = (patch: Partial<typeof c>) =>
    set({ ...s, schedule: { ...c, ...patch } });
  return (
    <div className="delivery-editor">
      <label>
        <input
          type="checkbox"
          checked={s.deliveryEnabled !== false}
          onChange={(e) => set({ ...s, deliveryEnabled: e.target.checked })}
        />{" "}
        Enable delivery
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!s.paused}
          onChange={(e) => set({ ...s, paused: e.target.checked })}
        />{" "}
        Temporarily pause delivery
      </label>
      <label>
        Charge method
        <select
          value={s.mode || "legacy"}
          onChange={(e) =>
            set({ ...s, mode: e.target.value as Config["mode"] })
          }
        >
          <option value="legacy">Base plus per km</option>
          <option value="fixed">Fixed base fee</option>
          <option value="distance">Distance ranges</option>
        </select>
      </label>
      <p>
        Start at zero. Each upper limit is included. The next range begins above
        that limit.
      </p>
      {ranges.map((r, i) => (
        <fieldset key={i} className="fee-row">
          <legend>Range {i + 1}</legend>
          {(["from", "to", "fee"] as const).map((k) => (
            <label key={k}>
              {k === "fee" ? "Fee ₹" : k === "from" ? "From km" : "To km"}
              <input
                type="number"
                min="0"
                required
                value={r[k]}
                onChange={(e) =>
                  set({
                    ...s,
                    ranges: ranges.map((x) =>
                      x === r ? { ...r, [k]: +e.target.value } : x,
                    ),
                  })
                }
              />
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={r.enabled}
              onChange={(e) =>
                set({
                  ...s,
                  ranges: ranges.map((x) =>
                    x === r ? { ...r, enabled: e.target.checked } : x,
                  ),
                })
              }
            />{" "}
            Enabled
          </label>
          <button
            type="button"
            onClick={() => set({ ...s, ranges: ranges.filter((x) => x !== r) })}
          >
            Remove range
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        className="add"
        onClick={() =>
          set({
            ...s,
            ranges: [
              ...ranges,
              {
                from: ranges.at(-1)?.to || 0,
                to: s.radius,
                enabled: true,
                fee: s.fee,
              },
            ],
          })
        }
      >
        Add range
      </button>
      <h3>Serviceable areas</h3>
      <p>Enter only approved Chennai PIN codes and distances. Leave the override blank to use the charge method.</p>
      {zones.map((r, i) => (
        <fieldset key={i} className="fee-row">
          {(["pin", "km", "override"] as const).map((k) => (
            <label key={k}>
              {k === "override"
                ? "Override ₹"
                : k === "pin"
                  ? "PIN"
                  : "Distance km"}
              <input
                type={k === "pin" ? "text" : "number"}
                min="0"
                inputMode="numeric"
                required={k !== "override"}
                value={r[k] ?? ""}
                onChange={(e) =>
                  set({
                    ...s,
                    zones: zones.map((x) =>
                      x === r
                        ? {
                            ...r,
                            [k]:
                              k === "pin"
                                ? e.target.value
                                : e.target.value === ""
                                  ? undefined
                                  : +e.target.value,
                          }
                        : x,
                    ),
                  })
                }
              />
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={r.enabled !== false}
              onChange={(e) =>
                set({
                  ...s,
                  zones: zones.map((x) =>
                    x === r ? { ...r, enabled: e.target.checked } : x,
                  ),
                })
              }
            />{" "}
            Available
          </label>
          <button
            type="button"
            onClick={() => set({ ...s, zones: zones.filter((x) => x !== r) })}
          >
            Remove PIN
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        className="add"
        onClick={() => set({ ...s, zones: [...zones, { pin: "", km: 0 }] })}
      >
        Add PIN
      </button>
      <h3 id="schedule">Delivery schedule · IST</h3>
      {(["enabled", "same", "next", "future"] as const).map((k, i) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={c[k]}
            onChange={(e) => update({ [k]: e.target.checked })}
          />{" "}
          {["Require a delivery slot", "Today", "Tomorrow", "Later dates"][i]}
        </label>
      ))}
      <div className="fee-row">
        {(["days", "preparation", "cutoff"] as const).map((k, i) => (
          <label key={k}>
            {
              ["Advance days (0–90)", "Preparation minutes", "Same-day cutoff"][
                i
              ]
            }
            <input
              type={i === 2 ? "time" : "number"}
              min="0"
              required
              value={c[k]}
              onChange={(e) =>
                update({ [k]: i === 2 ? e.target.value : +e.target.value })
              }
            />
          </label>
        ))}
      </div>
      Available weekdays
      <Days value={c.weekdays} onChange={(weekdays) => update({ weekdays })} />
      <h3>Holidays and blocked dates</h3>
      {c.blocked.map((date, i) => (
        <div className="row" key={i}>
          <input
            aria-label="Blocked date"
            type="date"
            required
            value={date}
            onChange={(e) =>
              update({
                blocked: c.blocked.map((v, j) =>
                  i === j ? e.target.value : v,
                ),
              })
            }
          />
          <button
            type="button"
            onClick={() =>
              update({ blocked: c.blocked.filter((_, j) => j !== i) })
            }
          >
            Remove date
          </button>
        </div>
      ))}
      <button
        type="button"
        className="add"
        onClick={() => update({ blocked: [...c.blocked, ""] })}
      >
        Block date
      </button>
      <h3>Time slots</h3>
      {c.slots.map((t) => {
        const patch = (p: Partial<typeof t>) =>
          update({ slots: c.slots.map((x) => (x === t ? { ...t, ...p } : x)) });
        return (
          <fieldset key={t.id}>
            <div className="fee-row">
              {(["title", "start", "end", "capacity"] as const).map((k, i) => (
                <label key={k}>
                  {["Name", "Start", "End", "Order cap (optional)"][i]}
                  <input
                    type={["text", "time", "time", "number"][i]}
                    required={i !== 3}
                    min={i === 3 ? 1 : undefined}
                    value={t[k] ?? ""}
                    onChange={(e) =>
                      patch({
                        [k]:
                          i === 3
                            ? +e.target.value || undefined
                            : e.target.value,
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <Days
              value={t.weekdays}
              onChange={(weekdays) => patch({ weekdays })}
            />
            <label>
              <input
                type="checkbox"
                checked={t.enabled}
                onChange={(e) => patch({ enabled: e.target.checked })}
              />{" "}
              Enabled
            </label>
            <button
              type="button"
              onClick={() => update({ slots: c.slots.filter((x) => x !== t) })}
            >
              Remove slot
            </button>
          </fieldset>
        );
      })}
      <button
        type="button"
        className="add"
        onClick={() =>
          update({
            slots: [
              ...c.slots,
              {
                id: crypto.randomUUID(),
                title: "",
                start: "",
                end: "",
                weekdays: all,
                enabled: true,
              },
            ],
          })
        }
      >
        Add slot
      </button>
    </div>
  );
}
