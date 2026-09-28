package com.jkeen.meetingai;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.jkeen.meetingai.recorder.BackgroundRecorderPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BackgroundRecorderPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
