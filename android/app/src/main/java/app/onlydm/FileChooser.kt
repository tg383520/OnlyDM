package app.onlydm

import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Log
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.widget.Toast

// 웹뷰 파일 선택·카메라 촬영. MainActivity의 onShowFileChooser·onActivityResult가 이리로 넘긴다.
internal class FileChooser(private val activity: Activity) {
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var fileParams: WebChromeClient.FileChooserParams? = null
    private val cameraUris = mutableListOf<Uri>()

    fun show(
        callback: ValueCallback<Array<Uri>>,
        params: WebChromeClient.FileChooserParams
    ): Boolean {
        finish(null) // 이전 요청이 남아 있으면 null로 닫는다
        fileCallback = callback
        fileParams = params
        return try {
            if (params.isCaptureEnabled) {
                if (Build.VERSION.SDK_INT < 29) {
                    // API 28 이하는 카메라 저장 미지원(spec R2): 조용히 다른 동작을 하지 않는다.
                    finish(null)
                    Toast.makeText(
                        activity,
                        "이 기기에서는 카메라 바로 찍기를 지원하지 않아요",
                        Toast.LENGTH_SHORT
                    ).show()
                    return true
                }
                val shot = createCameraIntents(arrayOf("image/*")).firstOrNull()
                if (shot != null) {
                    @Suppress("DEPRECATION")
                    activity.startActivityForResult(shot, REQ_FILE)
                    return true
                }
            }
            val base = params.createIntent() // acceptTypes, 다중 선택 반영
            val chooser = Intent(Intent.ACTION_CHOOSER)
                .putExtra(Intent.EXTRA_INTENT, base)
            val extras = createCameraIntents(params.acceptTypes)
            if (extras.isNotEmpty()) {
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, extras.toTypedArray())
            }
            @Suppress("DEPRECATION")
            activity.startActivityForResult(chooser, REQ_FILE)
            true
        } catch (e: Exception) {
            Log.w(TAG, "file chooser failed: ${e.javaClass.simpleName}")
            finish(null)
            true
        }
    }

    // API 29 이상에서만 카메라 항목을 만든다. MediaStore에 빈 항목을 먼저 만들어 EXTRA_OUTPUT으로 넘긴다.
    private fun createCameraIntents(acceptTypes: Array<String>?): List<Intent> {
        if (Build.VERSION.SDK_INT < 29) return emptyList()
        val types = acceptTypes?.filter { it.isNotBlank() } ?: emptyList()
        val wantImage = types.isEmpty() || types.any { it.startsWith("image") || it == "*/*" }
        val wantVideo = types.isEmpty() || types.any { it.startsWith("video") || it == "*/*" }
        val result = mutableListOf<Intent>()
        try {
            val stamp = System.currentTimeMillis()
            if (wantImage) {
                val v = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, "OnlyDM_$stamp.jpg")
                    put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg")
                    put(MediaStore.MediaColumns.RELATIVE_PATH, "Pictures/OnlyDM")
                }
                val uri = activity.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v)
                if (uri != null) {
                    cameraUris.add(uri)
                    result.add(cameraIntent(MediaStore.ACTION_IMAGE_CAPTURE, uri))
                }
            }
            if (wantVideo) {
                val v = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, "OnlyDM_$stamp.mp4")
                    put(MediaStore.MediaColumns.MIME_TYPE, "video/mp4")
                    put(MediaStore.MediaColumns.RELATIVE_PATH, "Movies/OnlyDM")
                }
                val uri = activity.contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v)
                if (uri != null) {
                    cameraUris.add(uri)
                    result.add(cameraIntent(MediaStore.ACTION_VIDEO_CAPTURE, uri))
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "camera item failed: ${e.javaClass.simpleName}")
        }
        return result
    }

    private fun cameraIntent(action: String, output: Uri): Intent =
        Intent(action)
            .putExtra(MediaStore.EXTRA_OUTPUT, output)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)

    // 콜백은 한 번만 호출하고, 쓰지 않은 카메라 빈 항목은 지운다.
    fun finish(uris: Array<Uri>?) {
        val cb = fileCallback
        fileCallback = null
        fileParams = null
        val used = uris?.toSet() ?: emptySet()
        for (u in cameraUris) {
            if (u in used) continue
            try {
                activity.contentResolver.delete(u, null, null)
            } catch (e: Exception) {
                Log.w(TAG, "camera cleanup failed: ${e.javaClass.simpleName}")
            }
        }
        cameraUris.clear()
        try {
            cb?.onReceiveValue(uris)
        } catch (e: Exception) {
            Log.w(TAG, "file callback failed: ${e.javaClass.simpleName}")
        }
    }

    private fun cameraResultSize(u: Uri): Long = try {
        activity.contentResolver.openAssetFileDescriptor(u, "r")?.use { it.length } ?: 0L
    } catch (e: Exception) {
        0L
    }

    // REQ_FILE 결과를 받아 선택한 파일 또는 촬영 결과를 넘긴다.
    fun onResult(resultCode: Int, data: Intent?) {
        var uris: Array<Uri>? = null
        try {
            if (resultCode == Activity.RESULT_OK) {
                val picked = mutableListOf<Uri>()
                data?.data?.let { picked.add(it) }
                val clip = data?.clipData
                if (clip != null) {
                    for (i in 0 until clip.itemCount) {
                        clip.getItemAt(i).uri?.let { if (it !in picked) picked.add(it) }
                    }
                }
                uris = if (picked.isEmpty()) null else picked.toTypedArray()
                if (uris == null || uris.isEmpty()) {
                    // 카메라 촬영: 데이터 없이 EXTRA_OUTPUT 항목에 저장된다. 내용이 있는 항목만 쓴다.
                    val shot = cameraUris.filter { cameraResultSize(it) > 0L }
                    uris = if (shot.isEmpty()) null else shot.toTypedArray()
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "file result failed: ${e.javaClass.simpleName}")
            uris = null
        }
        finish(uris)
    }

    companion object {
        private const val TAG = "OnlyDM"
        const val REQ_FILE = 1301
    }
}
