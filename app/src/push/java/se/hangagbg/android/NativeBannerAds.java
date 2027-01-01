package se.hangagbg.android;

import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

/** One small anchored banner, loaded only after UMP permits advertising requests. */
public final class NativeBannerAds implements BannerAds {
    private static final String LIVE_UNIT="ca-app-pub-5491165047819615/4676475395";
    private static final String TEST_UNIT="ca-app-pub-3940256099942544/9214589741";
    private final Activity activity;
    private final FrameLayout root;
    private final WebView web;
    private final LinearLayout host;
    private final TextView label;
    private final ConsentInformation consent;
    private AdView banner;
    private boolean started,initializing,initialized,destroyed,keyboard,eligible,loaded,privacyOpen,paused;
    private int navigationHeight,bannerWidth;
    private long failedAt;

    public NativeBannerAds(Activity activity,FrameLayout root,WebView web) {
        this.activity=activity;this.root=root;this.web=web;
        consent=UserMessagingPlatform.getConsentInformation(activity);
        host=new LinearLayout(activity);host.setOrientation(LinearLayout.VERTICAL);host.setGravity(Gravity.CENTER_HORIZONTAL);
        host.setBackgroundColor(0xff131b1a);host.setPadding(0,dp(8),0,dp(8));host.setVisibility(View.GONE);
        label=new TextView(activity);label.setText("Annons");label.setTextSize(10);label.setTextColor(0xffb2bfb7);
        label.setGravity(Gravity.CENTER);host.addView(label,new LinearLayout.LayoutParams(-1,dp(18)));
        FrameLayout.LayoutParams layout=new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
        root.addView(host,layout);
        // Refresh the adaptive size after rotation, split-screen or a changed window width.
        root.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{
            if(destroyed)return;
            if(banner!=null&&width()!=bannerWidth){discardBanner();loadIfEligible();}
            else if(banner==null)loadIfEligible();
        });
    }
    private int dp(int value){return Math.round(value*activity.getResources().getDisplayMetrics().density);}
    private int width(){return Math.min(760,Math.max(0,Math.round((root.getWidth()-root.getPaddingLeft()-root.getPaddingRight())/activity.getResources().getDisplayMetrics().density)));}
    private boolean alive(){return !destroyed&&!activity.isFinishing()&&!activity.isDestroyed();}
    private boolean mayShow(){return alive()&&eligible&&!keyboard&&!privacyOpen&&!paused&&consent.canRequestAds();}
    private void state() {
        if(!alive())return;
        boolean required=consent.getPrivacyOptionsRequirementStatus()==ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
        int height=host.getVisibility()==View.VISIBLE&&banner!=null?banner.getAdSize().getHeightInPixels(activity)+dp(34):0;
        float cssHeight=height/activity.getResources().getDisplayMetrics().density;
        web.evaluateJavascript("window.hangaAdState?.("+cssHeight+","+required+")",null);
    }
    @Override public void start() {
        if(started||!alive())return;started=true;
        consent.requestConsentInfoUpdate(activity,new ConsentRequestParameters.Builder().build(),()->{
            if(!alive())return;
            UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity,error->{
                if(!alive())return;state();initializeIfAllowed();
            });
        },error->{if(alive()){state();initializeIfAllowed();}});
    }
    private void initializeIfAllowed() {
        if(!alive()||!consent.canRequestAds())return;
        if(initialized){loadIfEligible();return;}
        if(initializing)return;initializing=true;
        new Thread(()->MobileAds.initialize(activity,status->activity.runOnUiThread(()->{
            if(!alive())return;initializing=false;initialized=true;loadIfEligible();
        })),"hanga-ads-init").start();
    }
    @Override public void placement(String route,int height,String language) {
        if(!alive())return;
        eligible=AdPlacement.allowed(route);navigationHeight=AdPlacement.navigationHeight(height);
        label.setText("en".equals(language)?"Advertisement":"Annons");
        FrameLayout.LayoutParams layout=(FrameLayout.LayoutParams)host.getLayoutParams();
        layout.bottomMargin=dp(navigationHeight);host.setLayoutParams(layout);
        if(!mayShow()){if(banner!=null)banner.pause();host.setVisibility(View.GONE);state();return;}
        if(banner!=null){banner.resume();host.setVisibility(loaded?View.VISIBLE:View.GONE);state();}
        loadIfEligible();
    }
    private void loadIfEligible() {
        if(!initialized||!mayShow()||banner!=null||width()<200)return;
        if(failedAt>0&&SystemClock.elapsedRealtime()-failedAt<60000)return;
        bannerWidth=width();AdView view=new AdView(activity);banner=view;loaded=false;
        boolean debug=(activity.getApplicationInfo().flags&ApplicationInfo.FLAG_DEBUGGABLE)!=0;
        view.setAdUnitId(debug?TEST_UNIT:LIVE_UNIT);
        view.setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(activity,bannerWidth));
        host.addView(view,new LinearLayout.LayoutParams(-2,-2));
        view.setAdListener(new AdListener(){
            @Override public void onAdLoaded(){
                if(!alive()||banner!=view)return;loaded=true;failedAt=0;
                host.setVisibility(mayShow()?View.VISIBLE:View.GONE);
                if(!mayShow())view.pause();state();
            }
            @Override public void onAdFailedToLoad(LoadAdError error){
                if(!alive()||banner!=view)return;failedAt=SystemClock.elapsedRealtime();discardBanner();
            }
        });
        view.loadAd(new AdRequest.Builder().build());
    }
    private void discardBanner(){
        host.setVisibility(View.GONE);loaded=false;
        if(banner!=null){host.removeView(banner);banner.destroy();banner=null;}
        state();
    }
    @Override public void keyboard(boolean visible){
        if(keyboard==visible)return;keyboard=visible;
        if(visible){if(banner!=null)banner.pause();host.setVisibility(View.GONE);state();}
        else if(mayShow()){if(banner!=null){banner.resume();host.setVisibility(loaded?View.VISIBLE:View.GONE);}loadIfEligible();state();}
    }
    @Override public void privacy(){
        if(!alive()||privacyOpen||consent.getPrivacyOptionsRequirementStatus()!=ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED)return;
        privacyOpen=true;discardBanner();
        UserMessagingPlatform.showPrivacyOptionsForm(activity,error->{
            if(!alive())return;privacyOpen=false;state();initializeIfAllowed();
        });
    }
    @Override public void resume(){paused=false;if(initialized&&mayShow()){if(banner!=null){banner.resume();host.setVisibility(loaded?View.VISIBLE:View.GONE);}loadIfEligible();}state();}
    @Override public void pause(){paused=true;if(banner!=null)banner.pause();host.setVisibility(View.GONE);state();}
    @Override public void destroy(){if(destroyed)return;discardBanner();destroyed=true;root.removeView(host);}
}
