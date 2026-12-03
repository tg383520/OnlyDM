# 웹뷰 브리지: @JavascriptInterface 메서드는 JS에서 이름으로 부르므로 지우거나 이름을 바꾸지 않는다.
-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# 매니페스트 컴포넌트(액티비티·알림 리스너 서비스)는 시스템이 이름으로 찾는다.
# AAPT 규칙이 자동으로 지키지만 명시해 둔다.
-keep class app.onlydm.MainActivity { <init>(); }
-keep class app.onlydm.DmListenerService { <init>(); }
