import { Dropdown, Field, Option } from '@fluentui/react-components';
import type { PreviewDataState } from '../api/previewState';
import { useWorkbench } from '../workbenchContext';

const states: PreviewDataState[] = ['data', 'loading', 'error', 'empty'];

export function StateSwitcher() {
  const { fixture, setFixture } = useWorkbench();
  if (!import.meta.env.DEV) return null;

  return (
    <aside className="fixture-switcher" aria-label="Synthetic UI fixture controls">
      <span className="fixture-label">SYNTHETIC UI FIXTURE</span>
      <Field label="State" orientation="horizontal">
        <Dropdown size="small" value={fixture} selectedOptions={[fixture]} onOptionSelect={(_event, data) => {
          const next = states.find((state) => state === data.optionValue);
          if (next) setFixture(next);
        }}>
          {states.map((state) => <Option key={state} value={state}>{state}</Option>)}
        </Dropdown>
      </Field>
      <span className="muted">Example content only. Actual provider evidence is unchanged.</span>
    </aside>
  );
}