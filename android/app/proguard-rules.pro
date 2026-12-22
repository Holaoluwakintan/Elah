# ELAH release rules (Phase 9: minify + shrinkResources enabled).
# Capacitor bridge classes are reached reflectively from the WebView.
-keep class com.getcapacitor.** { *; }
-keep class com.blossom.elahwarrior.** { *; }
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
