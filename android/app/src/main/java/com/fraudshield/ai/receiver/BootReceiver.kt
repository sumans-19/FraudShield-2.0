package com.fraudshield.ai.receiver

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import com.fraudshield.ai.permissions.PermissionManager
import com.fraudshield.ai.service.CallMonitorService

/**
 * Receiver that listens for device boot completion.
 * Restarts the CallMonitorService so scam detection resumes
 * automatically after a reboot — the user doesn't need to open the app.
 */
class BootReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "BootReceiver"
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            Log.d(TAG, "Device booted — checking if monitoring can resume")

            if (PermissionManager.hasAllPermissions(context)) {
                Log.i(TAG, "All permissions granted — starting CallMonitorService")
                CallMonitorService.start(context)
            } else {
                Log.w(TAG, "Not all permissions granted — skipping service start")
            }
        }
    }
}

