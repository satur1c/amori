package com.amori.daily;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.util.Base64;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;

@CapacitorPlugin(name = "HealthDocuments")
public class HealthDocumentsPlugin extends Plugin {
    @PluginMethod
    public void savePdf(PluginCall call) {
        pickDestination(call, "application/pdf", "AMORI-health.pdf");
    }

    @PluginMethod
    public void savePdfBytes(PluginCall call) {
        if (call.getString("base64") == null) {
            call.reject("Missing PDF bytes");
            return;
        }
        pickDestination(call, "application/pdf", "AMORI-health.pdf");
    }

    @PluginMethod
    public void saveFileBytes(PluginCall call) {
        String mimeType = call.getString("mimeType", "");
        boolean supported = "application/json".equals(mimeType) || "application/pdf".equals(mimeType)
            || "image/jpeg".equals(mimeType) || "image/png".equals(mimeType) || "image/webp".equals(mimeType);
        if (!supported || call.getString("base64") == null) {
            call.reject("Unsupported file or missing bytes");
            return;
        }
        pickDestination(call, mimeType, "AMORI");
    }

    private void pickDestination(PluginCall call, String mimeType, String fallbackName) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(mimeType)
            .putExtra(Intent.EXTRA_TITLE, call.getString("filename", fallbackName));
        startActivityForResult(call, intent, "saveResult");
    }

    @ActivityCallback
    private void saveResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri file = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || file == null) {
            JSObject response = new JSObject();
            response.put("saved", false);
            call.resolve(response);
            return;
        }
        new Thread(() -> {
            try (OutputStream stream = getContext().getContentResolver().openOutputStream(file)) {
                if (stream == null) throw new IOException("Cannot open selected file");
                String encoded = call.getString("base64");
                if (encoded == null) new HealthTable(call).write(stream, new PageRange[]{PageRange.ALL_PAGES});
                else stream.write(Base64.decode(encoded, Base64.DEFAULT));
                JSObject response = new JSObject();
                response.put("saved", true);
                call.resolve(response);
            } catch (IOException | RuntimeException error) {
                call.reject("Cannot save the file", error);
            }
        }).start();
    }

    @PluginMethod
    public void print(PluginCall call) {
        HealthTable table = new HealthTable(call);
        getActivity().runOnUiThread(() -> {
            try {
                PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                if (manager == null) {
                    call.reject("Printing is unavailable");
                    return;
                }
                manager.print("AMORI · Дневник здоровья", new PrintDocumentAdapter() {
                    @Override
                    public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes,
                        CancellationSignal signal, LayoutResultCallback callback, Bundle extras) {
                        if (signal.isCanceled()) { callback.onLayoutCancelled(); return; }
                        callback.onLayoutFinished(new PrintDocumentInfo.Builder("AMORI-health.pdf")
                            .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                            .setPageCount(table.pages.size()).build(), !newAttributes.equals(oldAttributes));
                    }

                    @Override
                    public void onWrite(PageRange[] pages, ParcelFileDescriptor destination,
                        CancellationSignal signal, WriteResultCallback callback) {
                        new Thread(() -> {
                            try (OutputStream stream = new ParcelFileDescriptor.AutoCloseOutputStream(destination)) {
                                if (signal.isCanceled()) { callback.onWriteCancelled(); return; }
                                table.write(stream,pages);
                                if (signal.isCanceled()) callback.onWriteCancelled();
                                else callback.onWriteFinished(pages);
                            } catch (IOException | RuntimeException error) {
                                callback.onWriteFailed("Не удалось распечатать таблицу AMORI");
                            }
                        }).start();
                    }
                }, new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4.asLandscape()).build());
                call.resolve();
            } catch (RuntimeException error) {
                call.reject("Cannot open Android printing", error);
            }
        });
    }

    private static class HealthTable {
        private static final int WIDTH = 842;
        private static final int HEIGHT = 595;
        private static final int LEFT = 28;
        private static final int START = 107;
        private static final int BOTTOM = 551;
        private static final int LINE = 13;
        private static final int[] COLUMNS = {99,68,101,103,112,185,118};
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final String title;
        private final String subtitle;
        private final JSONArray headers;
        private final List<List<String[]>> pages = new ArrayList<>();

        HealthTable(PluginCall call) {
            title = call.getString("title","AMORI");
            subtitle = call.getString("subtitle","");
            headers = call.getArray("headers");
            JSONArray rows = call.getArray("rows");
            prepare(rows == null ? new JSONArray() : rows);
        }

        private void prepare(JSONArray rows) {
            setFont(9,false);
            List<String[]> page = new ArrayList<>();
            pages.add(page);
            int y = START;
            for (int index=0; index<rows.length(); index++) {
                JSONArray row = rows.optJSONArray(index);
                if (row == null) continue;
                List<List<String>> cells = new ArrayList<>();
                int rowLines = 1;
                for (int column=0; column<COLUMNS.length; column++) {
                    List<String> cell = wrap(row.optString(column,""), COLUMNS[column]-12);
                    cells.add(cell);
                    rowLines = Math.max(rowLines,cell.size());
                }
                int wholeRowHeight = rowLines*LINE+9;
                if (y + wholeRowHeight > BOTTOM && wholeRowHeight <= BOTTOM-START) {
                    page = new ArrayList<>();
                    pages.add(page);
                    y = START;
                }
                for (int line=0; line<rowLines; line++) {
                    if (y+LINE+9 > BOTTOM) {
                        page = new ArrayList<>();
                        pages.add(page);
                        y = START;
                    }
                    String[] values = new String[COLUMNS.length];
                    for (int column=0; column<COLUMNS.length; column++) {
                        List<String> cell = cells.get(column);
                        values[column] = line<cell.size()?cell.get(line):"";
                    }
                    page.add(values);
                    y += LINE;
                }
                page.add(null);
                y += 9;
            }
        }

        private List<String> wrap(String value, int width) {
            List<String> lines = new ArrayList<>();
            for (String paragraph : value.split("\\r?\\n",-1)) {
                String remaining = paragraph;
                while (paint.measureText(remaining)>width) {
                    int count = Math.max(1,paint.breakText(remaining,true,width,null));
                    if (count < remaining.length() && Character.isHighSurrogate(remaining.charAt(count-1))) count--;
                    if (count==0) count=Math.min(2,remaining.length());
                    int space = remaining.lastIndexOf(' ', count-1);
                    if (space > 0) count = space;
                    lines.add(remaining.substring(0,count));
                    remaining = remaining.substring(count).trim();
                }
                lines.add(remaining);
            }
            return lines;
        }

        private void setFont(int size, boolean bold) {
            paint.setTypeface(Typeface.create("sans-serif",bold?Typeface.BOLD:Typeface.NORMAL));
            paint.setTextSize(size);
        }

        synchronized void write(OutputStream stream, PageRange[] requested) throws IOException {
            PdfDocument document = new PdfDocument();
            try {
                for (int index=0; index<pages.size(); index++) {
                    boolean selected = false;
                    for (PageRange range : requested) if (index >= range.getStart() && index <= range.getEnd()) selected = true;
                    if (!selected) continue;
                    PdfDocument.Page page = document.startPage(new PdfDocument.PageInfo.Builder(WIDTH,HEIGHT,index).create());
                    draw(page.getCanvas(),index);
                    document.finishPage(page);
                }
                document.writeTo(stream);
            } finally {
                document.close();
            }
        }

        private void draw(Canvas canvas,int index) {
            setFont(19,true);
            paint.setColor(Color.rgb(38,28,58));
            canvas.drawText(title,LEFT,39,paint);
            setFont(10,false);
            canvas.drawText(subtitle,LEFT,57,paint);
            paint.setColor(Color.rgb(235,228,247));
            canvas.drawRect(LEFT,71,WIDTH-LEFT,START,paint);
            setFont(9,true);
            paint.setColor(Color.rgb(38,28,58));
            int x = LEFT;
            for (int column=0; column<COLUMNS.length; column++) {
                List<String> lines = wrap(headers==null?"":headers.optString(column,""),COLUMNS[column]-12);
                for (int line=0; line<lines.size(); line++) canvas.drawText(lines.get(line),x+6,85+line*LINE,paint);
                x += COLUMNS[column];
            }
            int y = START;
            setFont(9,false);
            for (String[] row : pages.get(index)) {
                if (row == null) {
                    paint.setColor(Color.LTGRAY);
                    canvas.drawLine(LEFT,y+6,WIDTH-LEFT,y+6,paint);
                    y += 9;
                    continue;
                }
                x = LEFT;
                paint.setColor(Color.rgb(32,27,42));
                for (int column=0; column<COLUMNS.length; column++) {
                    canvas.drawText(row[column],x+6,y+11,paint);
                    x += COLUMNS[column];
                }
                y += LINE;
            }
            paint.setColor(Color.DKGRAY);
            canvas.drawText((index+1)+" / "+pages.size(),LEFT,574,paint);
        }
    }
}
