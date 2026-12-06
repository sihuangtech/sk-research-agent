import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { deskPreferences, useDeskPreference } from '../../hooks/useDeskPreference';
import { choices } from '../../state/workbenchPreferences';
import '../../styles/preference-controls.css';

type RowKey = keyof typeof choices;
function Row({
  name,
  title,
  hint,
  children,
}: {
  name: RowKey;
  title: string;
  hint?: string;
  children: (props: { id: string; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="settings-row reading-preference" data-pref={name}>
      <div>
        <h3>
          <label htmlFor={id}>{title}</label>
        </h3>
        {hint && <p id={`${id}-hint`}>{hint}</p>}
      </div>
      {children({ id, 'aria-describedby': hint ? `${id}-hint` : undefined })}
    </div>
  );
}

function Size({ name }: { name: 'chatSize' | 'editorSize' }) {
  const { t } = useTranslation('settings');
  const value = useDeskPreference(name);
  const values = choices[name];
  return (
    <Row name={name} title={t(name)}>
      {(props) => (
        <div className="preference-size">
          <input
            {...props}
            type="range"
            min={values[0]}
            max={values.at(-1)}
            step="2"
            value={value}
            aria-valuetext={`${value} px`}
            onChange={(event) => deskPreferences.write(name, event.target.value)}
          />
          <span aria-hidden="true">{value} px</span>
        </div>
      )}
    </Row>
  );
}
function Switch({ name }: { name: 'wrapLines' | 'toolOutput' }) {
  const { t } = useTranslation('settings');
  const value = useDeskPreference(name);
  const on = name === 'wrapLines' ? value === 'on' : value === 'unfolded';
  const flip = () => {
    if (name === 'wrapLines') deskPreferences.write(name, on ? 'off' : 'on');
    else deskPreferences.write(name, on ? 'folded' : 'unfolded');
  };
  return (
    <Row name={name} title={t(name)} hint={t(name === 'wrapLines' ? 'wrapHint' : 'toolOutputHint')}>
      {(props) => (
        <div className="preference-switch-control">
          {name === 'toolOutput' && <span aria-hidden="true">{t(on ? 'unfolded' : 'folded')}</span>}
          <button
            {...props}
            className="preference-switch"
            role="switch"
            aria-checked={on}
            type="button"
            onClick={flip}
          />
        </div>
      )}
    </Row>
  );
}
function Choice({ name }: { name: 'pdfScale' | 'sendKeys' }) {
  const { t } = useTranslation('settings');
  const { t: app } = useTranslation();
  const value = useDeskPreference(name);
  return (
    <Row
      name={name}
      title={t(name)}
      hint={t(name === 'sendKeys' ? 'sendKeysHint' : 'pdfScaleHint')}
    >
      {(props) => (
        <select
          {...props}
          value={value}
          onChange={(e) => deskPreferences.write(name, e.target.value)}
        >
          {choices[name].map((item) => (
            <option key={item} value={item}>
              {item === 'modified'
                ? app('sendShortcut')
                : item === 'enter'
                  ? t('enterSends')
                  : item === 'fit'
                    ? app('pdfFitWidth')
                    : `${Number(item) * 100}%`}
            </option>
          ))}
        </select>
      )}
    </Row>
  );
}

export default function WorkbenchPreferenceRows({
  section,
}: {
  section: 'conversation' | 'reading';
}) {
  return section === 'conversation' ? (
    <>
      <Choice name="sendKeys" />
      <Size name="chatSize" />
      <Switch name="toolOutput" />
    </>
  ) : (
    <>
      <Choice name="pdfScale" />
      <Size name="editorSize" />
      <Switch name="wrapLines" />
    </>
  );
}
