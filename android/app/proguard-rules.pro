# 웹뷰 브리지는 WebViewCompat.addWebMessageListener를 쓰므로 @JavascriptInterface 규칙이 필요 없다.
# 매니페스트 컴포넌트(액티비티·알림 리스너 서비스)는 시스템이 이름으로 찾는다.
# AAPT 규칙이 자동으로 지키지만 명시해 둔다.
-keep class app.onlydm.MainActivity { <init>(); }
-keep class app.onlydm.DmListenerService { <init>(); }
-keep class app.onlydm.PushAlarm { <init>(); }
