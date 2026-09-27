package com.jkeen.meetingai.recorder;

/**
 * Link between the foreground service (which outlives activities) and whichever plugin
 * instance is currently attached to a WebView. Events go nowhere while no page is attached;
 * finals are never lost that way because they are also in the session's FinalsLog.
 */
public final class RecorderHub {
    public interface Sink {
        void onInterim(String sessionId, String text);
        void onFinal(String sessionId, FinalsLog.Entry entry);
        /** state: connecting | connected | reconnecting | warning | fatal | stopped */
        void onState(String sessionId, String state, String detail, String code);
        void onLevel(String sessionId, float level);
    }

    private static volatile Sink sink;

    private RecorderHub() {}

    public static void attach(Sink s) { sink = s; }

    public static void detach(Sink s) { if (sink == s) sink = null; }

    static void interim(String sessionId, String text) {
        Sink s = sink;
        if (s != null) s.onInterim(sessionId, text);
    }

    static void fin(String sessionId, FinalsLog.Entry e) {
        Sink s = sink;
        if (s != null) s.onFinal(sessionId, e);
    }

    static void state(String sessionId, String state, String detail, String code) {
        Sink s = sink;
        if (s != null) s.onState(sessionId, state, detail == null ? "" : detail, code == null ? "" : code);
    }

    static void level(String sessionId, float level) {
        Sink s = sink;
        if (s != null) s.onLevel(sessionId, level);
    }
}
