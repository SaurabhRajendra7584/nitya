import React, {forwardRef, useCallback, useImperativeHandle, useRef} from 'react';
import {StyleSheet, View} from 'react-native';
import {WebView as RNWebView, type WebViewMessageEvent} from 'react-native-webview';
import editorHtml from '../scribe/editorHtml';
import {colors} from '../utils/theme';

export type ExportKind = 'pdf' | 'txt' | 'docx';
export type ExportMeta = {title?: string; date?: string; mood?: string};

export type RichEditorHandle = {
  exportAs(kind: ExportKind, meta: ExportMeta): void;
  importText(base64: string): void;
  importDocx(base64: string): void;
  importImages(dataUris: string[]): void;
};

type Props = {
  initialHtml: string;
  focusOnReady?: boolean;
  onChange: (html: string, text: string) => void;
  onExport: (e: {kind: ExportKind; base64?: string; html?: string}) => void;
  onError: (message: string) => void;
};

// Wraps the HTML editor (src/scribe/editor.html) in a WebView and bridges messages both ways.
// react-native-webview's class typings clash with React 19's JSX types, so type it loosely.
const WebView = RNWebView as unknown as React.ComponentType<any>;

const RichEditor = forwardRef<RichEditorHandle, Props>(function RichEditorImpl(
  {initialHtml, focusOnReady, onChange, onExport, onError},
  ref,
) {
  const web = useRef<{injectJavaScript(js: string): void}>(null);

  const call = useCallback((fn: string, ...args: string[]) => {
    const js = `window.__api.${fn}(${args.map(a => JSON.stringify(a)).join(',')});true;`;
    web.current?.injectJavaScript(js);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      exportAs: (kind, meta) => call('exportAs', kind, JSON.stringify(meta)),
      importText: b64 => call('importText', b64),
      importDocx: b64 => call('importDocx', b64),
      importImages: uris => call('importImages', JSON.stringify(uris)),
    }),
    [call],
  );

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let msg: any;
      try {
        msg = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      switch (msg.type) {
        case 'ready':
          call(
            'init',
            JSON.stringify({
              html: initialHtml,
              placeholder: 'Write freely. Nobody else will read this.',
              focus: !!focusOnReady,
            }),
          );
          break;
        case 'change':
          onChange(String(msg.html ?? ''), String(msg.text ?? ''));
          break;
        case 'export':
          onExport({kind: msg.kind, base64: msg.base64, html: msg.html});
          break;
        case 'error':
          onError(String(msg.message ?? 'Something went wrong'));
          break;
      }
    },
    [call, initialHtml, focusOnReady, onChange, onExport, onError],
  );

  return (
    <View style={styles.container}>
      <WebView
        ref={web}
        originWhitelist={['*']}
        source={{html: editorHtml}}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        allowUniversalAccessFromFileURLs={false}
        setSupportMultipleWindows={false}
        hideKeyboardAccessoryView
        keyboardDisplayRequiresUserAction={false}
        automaticallyAdjustContentInsets={false}
        overScrollMode="never"
        style={styles.web}
        onMessage={onMessage}
      />
    </View>
  );
});

export default RichEditor;

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.background},
  web: {flex: 1, backgroundColor: colors.background},
});
