import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { HandoffTemplate } from "@/lib/dashboard-actions";
import styles from "./dashboard.module.css";

export function SettingsFields({
  value,
  onChange,
  template = false,
}: {
  value: HandoffTemplate;
  onChange: (value: HandoffTemplate) => void;
  template?: boolean;
}) {
  return (
    <div className={styles.settingsFields}>
      <label>
        Room name
        <Input
          placeholder={template ? "Optional room name" : undefined}
          value={value.name}
          maxLength={120}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
        />
      </label>
      <label>
        Welcome message
        <Textarea
          className="min-h-28"
          placeholder="What should guests do first?"
          value={value.welcome_text}
          maxLength={5000}
          onChange={(event) => onChange({ ...value, welcome_text: event.target.value })}
        />
      </label>
      <div className={styles.settingsRow}>
        <label>
          Guest access
          <select
            value={value.delivery_mode}
            onChange={(event) =>
              onChange({
                ...value,
                delivery_mode: event.target.value as HandoffTemplate["delivery_mode"],
              })
            }
          >
            <option value="read_only">View only</option>
            <option value="collaborative">Can post</option>
          </select>
        </label>
        {template && (
          <label>
            Time limit
            <select
              value={value.retention_days}
              onChange={(event) =>
                onChange({
                  ...value,
                  retention_days: Number(event.target.value) as 7 | 30,
                })
              }
            >
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
            </select>
          </label>
        )}
      </div>
    </div>
  );
}
