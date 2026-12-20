import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { FileText, Image as ImageIcon, Trash2, Video } from 'lucide-react-native';
import { Banner, Body, Row } from './ui';
import { pickDocument, pickImageOrVideo } from '../../services/pickerService';
import { validateFile } from '../../services/submissionService';
import { space, tokens, typeScale, useTheme } from '../../theme';
import type { PickedFile } from '../../types';

export function formatFileSize(bytes?: number): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return 'size unknown';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * File attachment picker: document / photo / video, validated by
 * submissionService.validateFile before it is accepted. `note` lets the
 * caller state honestly what happens to the file (Scanner: sent to the
 * backend for extraction; Chat: local only).
 */
export default function AttachmentPicker({
  file,
  onChange,
  disabled,
  note,
}: {
  file?: PickedFile;
  onChange: (f: PickedFile | undefined) => void;
  disabled?: boolean;
  note?: string;
}) {
  const { c } = useTheme();
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);

  const pick = async (kind: 'document' | 'photo' | 'video') => {
    if (picking || disabled) return;
    setPicking(true);
    setError('');
    try {
      const f = await (kind === 'document' ? pickDocument() : pickImageOrVideo(kind));
      if (f) onChange(validateFile(f));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'File selection failed. Please retry.');
    } finally {
      setPicking(false);
    }
  };

  const option = (
    kind: 'document' | 'photo' | 'video',
    label: string,
    Icon: typeof FileText,
  ) => (
    <Pressable
      key={kind}
      disabled={disabled || picking}
      onPress={() => void pick(kind)}
      accessibilityRole="button"
      accessibilityLabel={`Attach ${label.toLowerCase()}`}
      accessibilityState={{ disabled: !!(disabled || picking), busy: picking }}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: tokens.touch + 8,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space(4),
        borderRadius: tokens.radius.md,
        borderWidth: tokens.border.thin,
        borderStyle: 'dashed',
        borderColor: c.borderStrong,
        backgroundColor: c.surfaceMuted,
        opacity: disabled || picking ? tokens.opacity.disabled : pressed ? tokens.opacity.pressed : 1,
      })}>
      <Icon color={c.pri} size={tokens.size.iconLarge} />
      <Body style={{ ...typeScale.caption, fontWeight: '700' }}>{label}</Body>
    </Pressable>
  );

  return (
    <View style={{ gap: space(10) }}>
      {file ? (
        <Row
          style={{
            gap: space(12),
            padding: tokens.spacing.regular,
            borderRadius: tokens.radius.md,
            borderWidth: tokens.border.thin,
            borderColor: c.line,
            backgroundColor: c.surfaceMuted,
          }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: tokens.radius.sm + 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.primarySoft,
            }}>
            <FileText color={c.pri} size={tokens.size.iconLarge} />
          </View>
          <View style={{ flex: 1, gap: space(2) }}>
            <Body numberOfLines={2} style={{ ...typeScale.bodySmall, fontWeight: '700' }}>
              {file.name}
            </Body>
            <Body muted style={typeScale.caption}>
              {[file.type, formatFileSize(file.size)].filter(Boolean).join(' · ')}
            </Body>
          </View>
          <Pressable
            disabled={disabled}
            onPress={() => onChange(undefined)}
            accessibilityRole="button"
            accessibilityLabel={`Remove attachment ${file.name}`}
            hitSlop={6}
            style={({ pressed }) => ({
              width: tokens.touch,
              height: tokens.touch,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: tokens.radius.md,
              opacity: disabled ? tokens.opacity.disabled : pressed ? tokens.opacity.pressed : 1,
            })}>
            <Trash2 color={c.bad} size={tokens.size.icon} />
          </Pressable>
        </Row>
      ) : (
        <Row style={{ gap: space(8), alignItems: 'stretch' }}>
          {option('document', 'Document', FileText)}
          {option('photo', 'Photo', ImageIcon)}
          {option('video', 'Video', Video)}
        </Row>
      )}
      {error ? <Banner tone="error" message={error} onDismiss={() => setError('')} /> : null}
      <Body muted style={typeScale.caption}>
        {note ??
          'Supported: PDF, DOCX, TXT/MD/HTML, images, audio and video up to 10 MB (backend limit). The file is only used when you run a verification.'}
      </Body>
    </View>
  );
}
