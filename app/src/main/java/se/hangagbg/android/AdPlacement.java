package se.hangagbg.android;

/** Pure placement rules, also enforced on the native side of the WebView bridge. */
public final class AdPlacement {
    private AdPlacement() {}
    public static boolean allowed(String route) {
        if(route==null)return false;
        String[] parts=route.split("/");
        String page=parts.length==0?"":parts[0];
        if(("friends".equals(page)&&parts.length>1)||("event".equals(page)&&parts.length>2))return false;
        return switch(page) {
            case "discover","plans","event","city","company","friends","member","profile","notices","about" -> true;
            default -> false;
        };
    }
    public static int navigationHeight(int height){return Math.max(0,Math.min(180,height));}
}
