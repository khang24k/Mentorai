import React, { useMemo } from 'react';
import { Feather } from '@expo/vector-icons';
import { marked, type Token, type Tokens } from 'marked';
import {
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors } from '../../ui';

interface MarkdownMessageProps {
  content: string;
  compact?: boolean;
}

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

const BULLET_SYMBOLS = ['•', '◦', '▪'] as const;

const openSafeUrl = (href?: string) => {
  if (!href || !/^(https?:\/\/|mailto:)/i.test(href)) return;
  void Linking.openURL(href).catch(() => {});
};

function renderInline(tokens: Token[], keyPrefix: string): React.ReactNode[] {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-in-${idx}`;
    switch (token.type) {
      case 'text': {
        const t = token as Tokens.Text;
        if (t.tokens && t.tokens.length > 0) {
          return <React.Fragment key={key}>{renderInline(t.tokens, key)}</React.Fragment>;
        }
        return t.text;
      }
      case 'escape':
        return (token as Tokens.Escape).text;
      case 'br':
        return '\n';
      case 'strong': {
        const t = token as Tokens.Strong;
        return (
          <Text key={key} style={mdStyles.bold}>
            {t.tokens?.length ? renderInline(t.tokens, key) : t.text}
          </Text>
        );
      }
      case 'em': {
        const t = token as Tokens.Em;
        return (
          <Text key={key} style={mdStyles.italic}>
            {t.tokens?.length ? renderInline(t.tokens, key) : t.text}
          </Text>
        );
      }
      case 'del': {
        const t = token as Tokens.Del;
        return (
          <Text key={key} style={mdStyles.strike}>
            {t.tokens?.length ? renderInline(t.tokens, key) : t.text}
          </Text>
        );
      }
      case 'codespan':
        return (
          <Text key={key} style={mdStyles.inlineCode}>
            {'\u00A0'}
            {(token as Tokens.Codespan).text}
            {'\u00A0'}
          </Text>
        );
      case 'link': {
        const t = token as Tokens.Link;
        return (
          <Text key={key} style={mdStyles.link} onPress={() => openSafeUrl(t.href)}>
            {t.tokens?.length ? renderInline(t.tokens, key) : t.text}
          </Text>
        );
      }
      case 'image': {
        const t = token as Tokens.Image;
        return t.text || t.href;
      }
      case 'html':
        return (token as Tokens.HTML).text;
      default:
        return 'raw' in token && typeof token.raw === 'string' ? token.raw : '';
    }
  });
}

function getHeadingStyle(depth: number, compact: boolean, isFirst: boolean) {
  const topMargin = isFirst ? 0 : compact ? 4 : 6;
  switch (depth) {
    case 1:
      return [
        mdStyles.h1,
        compact && { fontSize: 15.5, lineHeight: 22 },
        { marginTop: topMargin },
      ];
    case 2:
      return [
        mdStyles.h2,
        compact && { fontSize: 14.5, lineHeight: 20 },
        { marginTop: topMargin },
      ];
    case 3:
      return [
        mdStyles.h3,
        compact && { fontSize: 14, lineHeight: 20 },
        { marginTop: topMargin },
      ];
    default:
      return [
        mdStyles.h4,
        compact && { fontSize: 13, lineHeight: 18 },
        { marginTop: topMargin },
      ];
  }
}

function renderBlocks(
  tokens: Token[],
  compact: boolean,
  depth = 0,
  keyPrefix = 'b'
): React.ReactNode[] {
  const baseTextStyle = compact ? mdStyles.bodyCompact : mdStyles.body;
  let renderedCount = 0;

  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${depth}-${idx}`;

    if (token.type === 'space' || token.type === 'def' || token.type === 'checkbox') {
      return null;
    }

    const isFirst = renderedCount === 0;
    renderedCount += 1;

    switch (token.type) {
      case 'heading': {
        const t = token as Tokens.Heading;
        const headingContent = t.tokens?.length ? renderInline(t.tokens, key) : t.text;
        if (t.depth === 2) {
          return (
            <View
              key={key}
              style={[mdStyles.h2Wrap, { marginTop: isFirst ? 0 : compact ? 4 : 6 }]}
            >
              <Text selectable style={getHeadingStyle(t.depth, compact, true)}>
                {headingContent}
              </Text>
            </View>
          );
        }
        return (
          <Text selectable key={key} style={getHeadingStyle(t.depth, compact, isFirst)}>
            {headingContent}
          </Text>
        );
      }

      case 'paragraph': {
        const t = token as Tokens.Paragraph;
        return (
          <Text selectable key={key} style={baseTextStyle}>
            {t.tokens?.length ? renderInline(t.tokens, key) : t.text}
          </Text>
        );
      }

      case 'text': {
        const t = token as Tokens.Text;
        return (
          <Text selectable key={key} style={baseTextStyle}>
            {t.tokens && t.tokens.length > 0 ? renderInline(t.tokens, key) : t.text}
          </Text>
        );
      }

      case 'list': {
        const t = token as Tokens.List;
        const startNum = typeof t.start === 'number' ? t.start : 1;
        const bulletSymbol = BULLET_SYMBOLS[depth % BULLET_SYMBOLS.length];

        return (
          <View key={key} style={mdStyles.listWrap}>
            {t.items.map((item, itemIdx) => {
              const itemKey = `${key}-li-${itemIdx}`;
              const cleanTokens = item.tokens.filter((sub) => sub.type !== 'checkbox');

              return (
                <View key={itemKey} style={mdStyles.listRow}>
                  {item.task ? (
                    <View style={mdStyles.taskIconWrap}>
                      <Feather
                        name={item.checked ? 'check-square' : 'square'}
                        size={14}
                        color={item.checked ? colors.primary : colors.muted}
                      />
                    </View>
                  ) : (
                    <Text
                      style={[
                        mdStyles.listMarker,
                        t.ordered ? mdStyles.orderedMarker : mdStyles.bulletMarker,
                        compact && { fontSize: 13, lineHeight: 19 },
                      ]}
                    >
                      {t.ordered ? `${startNum + itemIdx}.` : bulletSymbol}
                    </Text>
                  )}
                  <View style={mdStyles.listContent}>
                    {cleanTokens.length > 0 ? (
                      renderBlocks(cleanTokens, compact, depth + 1, itemKey)
                    ) : (
                      <Text selectable style={baseTextStyle}>
                        {item.text}
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        );
      }

      case 'hr':
        return (
          <View
            key={key}
            style={[mdStyles.hr, compact && { marginVertical: 4 }]}
          />
        );

      case 'blockquote': {
        const t = token as Tokens.Blockquote;
        return (
          <View key={key} style={mdStyles.blockquote}>
            {t.tokens?.length ? (
              renderBlocks(t.tokens, compact, depth + 1, key)
            ) : (
              <Text selectable style={baseTextStyle}>
                {t.text}
              </Text>
            )}
          </View>
        );
      }

      case 'code': {
        const t = token as Tokens.Code;
        return (
          <View key={key} style={mdStyles.codeBlockCard}>
            <View style={mdStyles.codeBlockHeader}>
              <Text style={mdStyles.codeBlockLang}>{t.lang?.trim() || 'code'}</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={mdStyles.codeBlockScroll}
            >
              <Text selectable style={mdStyles.codeBlockText}>
                {t.text}
              </Text>
            </ScrollView>
          </View>
        );
      }

      case 'table': {
        const t = token as Tokens.Table;
        return (
          <View key={key} style={mdStyles.tableWrap}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View>
                <View style={mdStyles.tableHeaderRow}>
                  {t.header.map((cell, colIdx) => {
                    const textAlign = t.align[colIdx] || 'left';
                    return (
                      <View key={`${key}-th-${colIdx}`} style={mdStyles.tableCell}>
                        <Text
                          selectable
                          style={[mdStyles.tableHeaderText, { textAlign }]}
                        >
                          {cell.tokens?.length
                            ? renderInline(cell.tokens, `${key}-th-${colIdx}`)
                            : cell.text}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                {t.rows.map((row, rowIdx) => (
                  <View
                    key={`${key}-tr-${rowIdx}`}
                    style={[
                      mdStyles.tableRow,
                      rowIdx % 2 === 1 && mdStyles.tableRowZebra,
                      rowIdx === t.rows.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    {row.map((cell, colIdx) => {
                      const textAlign = t.align[colIdx] || 'left';
                      return (
                        <View key={`${key}-td-${rowIdx}-${colIdx}`} style={mdStyles.tableCell}>
                          <Text
                            selectable
                            style={[mdStyles.tableCellText, { textAlign }]}
                          >
                            {cell.tokens?.length
                              ? renderInline(cell.tokens, `${key}-td-${rowIdx}-${colIdx}`)
                              : cell.text}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        );
      }

      case 'html': {
        const t = token as Tokens.HTML;
        if (!t.text.trim()) return null;
        return (
          <Text selectable key={key} style={baseTextStyle}>
            {t.text}
          </Text>
        );
      }

      default: {
        if ('text' in token && typeof token.text === 'string' && token.text.trim()) {
          return (
            <Text selectable key={key} style={baseTextStyle}>
              {token.text}
            </Text>
          );
        }
        return null;
      }
    }
  });
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = React.memo(
  ({ content, compact = false }) => {
    const parsed = useMemo(() => {
      try {
        return {
          ok: true as const,
          tokens: marked.lexer(content || '', { gfm: true, breaks: true }),
        };
      } catch {
        return { ok: false as const, tokens: [] as Token[] };
      }
    }, [content]);

    if (!parsed.ok) {
      return (
        <Text selectable style={compact ? mdStyles.bodyCompact : mdStyles.body}>
          {content}
        </Text>
      );
    }

    return <View style={mdStyles.root}>{renderBlocks(parsed.tokens, compact)}</View>;
  }
);

MarkdownMessage.displayName = 'MarkdownMessage';

const mdStyles = StyleSheet.create({
  root: {
    gap: 6,
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.inkBody,
  },
  bodyCompact: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkBody,
  },
  h1: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.ink,
  },
  h2Wrap: {
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSubtle,
    paddingBottom: 4,
  },
  h2: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.ink,
  },
  h3: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '700',
    color: colors.primaryDeep,
  },
  h4: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.ink,
  },
  bold: {
    fontWeight: '700',
    color: colors.ink,
  },
  italic: {
    fontStyle: 'italic',
    color: colors.inkBody,
  },
  strike: {
    textDecorationLine: 'line-through',
    color: colors.muted,
  },
  inlineCode: {
    fontFamily: MONO_FONT,
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.primaryStrong,
    backgroundColor: colors.skySoft,
    borderRadius: 5,
  },
  link: {
    color: colors.skyText,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  listWrap: {
    gap: 5,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  listMarker: {
    minWidth: 14,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '700',
  },
  bulletMarker: {
    color: colors.primary,
    textAlign: 'center',
  },
  orderedMarker: {
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  taskIconWrap: {
    paddingTop: 3,
  },
  listContent: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  hr: {
    height: 1,
    backgroundColor: colors.line,
    marginVertical: 6,
  },
  blockquote: {
    borderLeftWidth: 3,
    borderLeftColor: '#38BDF8',
    backgroundColor: colors.skySoft,
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 11,
    gap: 4,
  },
  codeBlockCard: {
    backgroundColor: '#0F172A',
    borderColor: '#1E293B',
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  codeBlockHeader: {
    backgroundColor: '#020617',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  codeBlockLang: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
    textTransform: 'uppercase',
  },
  codeBlockScroll: {
    padding: 11,
  },
  codeBlockText: {
    fontFamily: MONO_FONT,
    fontSize: 12.5,
    lineHeight: 19,
    color: '#F1F5F9',
  },
  tableWrap: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.lineInput,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: colors.skySoft,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineInput,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSubtle,
  },
  tableRowZebra: {
    backgroundColor: colors.surface,
  },
  tableCell: {
    minWidth: 104,
    maxWidth: 220,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tableHeaderText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  tableCellText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.inkBody,
  },
});
