import type { ShortcutGroup } from './shortcuts';

/** Shortcut groups as tables of key chips and what they do (Study's Keys panel, the overlay's Keys card). */
export function ShortcutList({ groups }: { groups: readonly ShortcutGroup[] }) {
  return (
    <div className="shortcut-groups">
      {groups.map((group) => (
        <section key={group.title} className="shortcut-group">
          <h3 className="shortcut-title">{group.title}</h3>
          {group.where && <p className="shortcut-where">{group.where}</p>}
          <table className="shortcut-table">
            <tbody>
              {group.items.map((item) => (
                <tr key={item.action}>
                  <td className="shortcut-keys">
                    {item.keys.map((combo, i) => (
                      <span key={i} className="shortcut-combo">
                        {i > 0 && <span className="shortcut-or">/</span>}
                        {combo.map((key, j) => (
                          <span key={j}>
                            {j > 0 && <span className="shortcut-plus">+</span>}
                            <kbd>{key}</kbd>
                          </span>
                        ))}
                      </span>
                    ))}
                  </td>
                  <td className="shortcut-action">{item.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
