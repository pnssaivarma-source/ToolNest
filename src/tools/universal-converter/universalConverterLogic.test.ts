import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import {
  AVAILABLE_OUTPUTS,
  convertUniversalFile,
  decodeBmpToRgba,
  decodeTiffToRgba,
  detectAndLoadUniversalFile,
  encodeRgbaToBmpBlob,
  encodeRgbaToTiffBlob,
  htmlToMarkdown,
  htmlToPlainText,
  markdownToHtmlBody,
} from './universalConverterLogic';

describe('universalConverterLogic', () => {
  it('encodes and decodes 24-bit BMP and 32-bit RGBA TIFF pixel-accurately', async () => {
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 255,   0, 255, 0, 255,
      0, 0, 255, 255,   255, 255, 0, 128,
    ]);

    const bmpBlob = encodeRgbaToBmpBlob(2, 2, rgba);
    const bmpBytes = new Uint8Array(await readBlobAsArrayBuffer(bmpBlob));
    expect(bmpBytes[0]).toBe(0x42);
    expect(bmpBytes[1]).toBe(0x4d);
    const decodedBmp = decodeBmpToRgba(bmpBytes);
    expect(decodedBmp.width).toBe(2);
    expect(decodedBmp.height).toBe(2);
    expect(Array.from(decodedBmp.rgba.slice(0, 4))).toEqual([255, 0, 0, 255]);

    const tiffBlob = encodeRgbaToTiffBlob(2, 2, rgba);
    const tiffBytes = new Uint8Array(await readBlobAsArrayBuffer(tiffBlob));
    expect(tiffBytes[0]).toBe(0x49);
    expect(tiffBytes[1]).toBe(0x49);
    const decodedTiff = decodeTiffToRgba(tiffBytes);
    expect(decodedTiff.width).toBe(2);
    expect(decodedTiff.height).toBe(2);
    expect(Array.from(decodedTiff.rgba)).toEqual(Array.from(rgba));
  });

  it('rejects empty, binary, and spoofed-extension files', async () => {
    const empty = await detectAndLoadUniversalFile(new File([], 'empty.txt'));
    expect(empty.ok).toBe(false);

    const spoofPng = await detectAndLoadUniversalFile(
      new File(['not actually a png'], 'spoof.png', { type: 'image/png' }),
    );
    expect(spoofPng.ok).toBe(false);
    if (!spoofPng.ok) {
      expect(spoofPng.error).toContain('does not contain a valid image signature');
    }

    const binary = await detectAndLoadUniversalFile(
      new File([new Uint8Array([0x01, 0x00, 0x02, 0x03])], 'data.bin'),
    );
    expect(binary.ok).toBe(false);
  });

  it('converts all text, markdown, html, csv, and json pairs accurately and rejects invalid pairs', async () => {
    // Markdown -> HTML & TXT
    const mdRes = await detectAndLoadUniversalFile(
      new File(['# Heading\n\nHello **World**'], 'readme.md'),
    );
    expect(mdRes.ok).toBe(true);
    if (!mdRes.ok) return;
    expect(AVAILABLE_OUTPUTS.md).toEqual(['html', 'txt']);
    const mdToHtml = await convertUniversalFile(mdRes.item, 'html');
    expect(mdToHtml.previewText).toContain('<h1>Heading</h1>');
    expect(mdToHtml.previewText).toContain('<strong>World</strong>');
    const mdToTxt = await convertUniversalFile(mdRes.item, 'txt');
    expect(mdToTxt.previewText).toBe('Heading\n\nHello World');

    // HTML -> MD & TXT
    const htmlRes = await detectAndLoadUniversalFile(
      new File(['<h1>Title</h1><p>Body <strong>bold</strong></p>'], 'page.html'),
    );
    expect(htmlRes.ok).toBe(true);
    if (!htmlRes.ok) return;
    expect((await convertUniversalFile(htmlRes.item, 'md')).previewText).toContain('# Title');
    expect((await convertUniversalFile(htmlRes.item, 'txt')).previewText).toContain('Body bold');

    // TXT -> HTML & MD
    const txtRes = await detectAndLoadUniversalFile(new File(['Line one'], 'notes.txt'));
    expect(txtRes.ok).toBe(true);
    if (!txtRes.ok) return;
    expect((await convertUniversalFile(txtRes.item, 'html')).previewText).toContain('<p>Line one</p>');
    expect((await convertUniversalFile(txtRes.item, 'md')).previewText).toBe('Line one');

    // CSV -> JSON, HTML, MD
    const csvRes = await detectAndLoadUniversalFile(new File(['name,score\nAda,100'], 'scores.csv'));
    expect(csvRes.ok).toBe(true);
    if (!csvRes.ok) return;
    expect((await convertUniversalFile(csvRes.item, 'json')).previewText).toContain('"Ada"');
    expect((await convertUniversalFile(csvRes.item, 'html')).previewText).toContain('<table>');
    expect((await convertUniversalFile(csvRes.item, 'md')).previewText).toContain('| name | score |');

    // JSON -> CSV, HTML, MD, TXT
    const jsonRes = await detectAndLoadUniversalFile(
      new File(['[{"city":"Tokyo","pop":14}]'], 'cities.json'),
    );
    expect(jsonRes.ok).toBe(true);
    if (!jsonRes.ok) return;
    expect((await convertUniversalFile(jsonRes.item, 'csv')).previewText).toContain('city,pop');
    expect((await convertUniversalFile(jsonRes.item, 'html')).previewText).toContain('<td>Tokyo</td>');
    expect((await convertUniversalFile(jsonRes.item, 'md')).previewText).toContain('| Tokyo | 14 |');
    expect((await convertUniversalFile(jsonRes.item, 'txt')).previewText).toContain('"Tokyo"');

    // Unsupported cross-family conversion throws cleanly
    await expect(convertUniversalFile(jsonRes.item, 'png')).rejects.toThrow('not supported');
  });

  it('rejects non-8-bit TIFFs and sanitizes Markdown/HTML links and script/style elements cleanly', () => {
    // Patch BitsPerSample in a 1x1 TIFF to 16-bit
    const rgba = new Uint8ClampedArray([255, 0, 0, 255]);
    const tiffBlob = encodeRgbaToTiffBlob(1, 1, rgba);
    return readBlobAsArrayBuffer(tiffBlob).then((buf) => {
      const bytes = new Uint8Array(buf);
      const view = new DataView(bytes.buffer);
      const ifdOffset = view.getUint32(4, true);
      const count = view.getUint16(ifdOffset, true);
      for (let i = 0; i < count; i++) {
        const entry = ifdOffset + 2 + i * 12;
        if (view.getUint16(entry, true) === 258) {
          const bpsOffset = view.getUint32(entry + 8, true);
          view.setUint16(bpsOffset, 16, true);
        }
      }
      expect(() => decodeTiffToRgba(bytes)).toThrow('Unsupported TIFF bit depth');

      const mdHtml = markdownToHtmlBody('See [Docs](https://toolspear.example/q?a=1&b=2) and [Bad](javascript:alert(1))');
      expect(mdHtml).toContain('href="https://toolspear.example/q?a=1&amp;b=2"');
      expect(mdHtml).not.toContain('&amp;amp;');
      expect(mdHtml).toContain('rel="noopener noreferrer"');
      expect(mdHtml).toContain('href="#"');

      const rawHtml = '<style>.x{color:red}</style><script>alert(1)</script><p>Clean <a href="javascript:evil()">Link</a></p>';
      expect(htmlToMarkdown(rawHtml)).toBe('Clean Link');
      expect(htmlToPlainText(rawHtml)).toBe('Clean Link');
    });
  });
});
