package se.hangagbg.android;

import android.app.Activity;
import android.webkit.WebView;
import android.widget.FrameLayout;

/** The offline demo neither links nor initializes an advertising SDK. */
public interface BannerAds {
    void start();
    void placement(String route, int navigationHeight, String language);
    void keyboard(boolean visible);
    void privacy();
    void resume();
    void pause();
    void destroy();
    static BannerAds create(Activity activity, FrameLayout root, WebView web) {
        if(activity.getPackageName().endsWith(".demo"))return null;
        try {
            return (BannerAds)Class.forName("se.hangagbg.android.NativeBannerAds")
                .getConstructor(Activity.class,FrameLayout.class,WebView.class).newInstance(activity,root,web);
        } catch(ReflectiveOperationException|LinkageError error){return null;}
    }
}
