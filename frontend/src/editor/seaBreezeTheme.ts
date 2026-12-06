import type { Monaco } from '@monaco-editor/react';

export const editorThemeName = (dark: boolean) => (dark ? 'sea-breeze-night' : 'sea-breeze-paper');

/** 仅调用一次。Monaco 需要十六进制颜色而不是 CSS 变量，因此外观切换后读取
 * 已经生效的桌面色表；这样系统主题、用户手动切换和编辑区域总是保持一致。 */
export function syncEditorTheme(monaco: Monaco) {
  const apply = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    const theme = editorThemeName(dark);
    const styles = getComputedStyle(document.documentElement);
    const color = (name: string) => styles.getPropertyValue('--' + name).trim();
    const syntax = (name: string) => color(name).slice(1);
    monaco.editor.defineTheme(theme, {
      base: dark ? 'vs-dark' : 'vs',
      inherit: true,
      rules: [
        { token: 'comment', foreground: syntax('muted'), fontStyle: 'italic' },
        { token: 'keyword', foreground: syntax('accent') },
        { token: 'string', foreground: syntax('success') },
        { token: 'number', foreground: syntax('warn') },
      ],
      colors: {
        'editor.background': color('paper'),
        'editor.foreground': color('ink'),
        'editorGutter.background': color('paper'),
        'editorLineNumber.foreground': color('muted'),
        'editorLineNumber.activeForeground': color('accent'),
        'editorCursor.foreground': color('accent'),
        'editor.selectionBackground': color('editor-selection'),
        'editorWidget.background': color('panel'),
        'editorWidget.foreground': color('ink'),
        'editorWidget.border': color('rule'),
        focusBorder: color('accent'),
      },
    });
    monaco.editor.setTheme(theme);
  };
  apply();
  // Monaco 按需初始化且是本窗口的单例，监听器与该窗口生命周期一致。
  window.addEventListener('second-moon.appearance', apply);
}
