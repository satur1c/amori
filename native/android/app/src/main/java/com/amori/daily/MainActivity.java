package com.amori.daily;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(WeeklyHighlightsPlugin.class);
        registerPlugin(HealthDocumentsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
