package com.smsexpensetracker

import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray

class SmsReaderModule(
  reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "SmsReaderModule"

  @ReactMethod
  fun getInboxMessages(minTimestamp: Double, promise: Promise) {
    try {
      val messages = Arguments.createArray()
      val cursor = reactApplicationContext.contentResolver.query(
        Uri.parse("content://sms/inbox"),
        arrayOf("_id", "address", "body", "date"),
        "date >= ?",
        arrayOf(minTimestamp.toLong().toString()),
        "date DESC",
      )

      cursor?.use {
        val idIndex = it.getColumnIndexOrThrow("_id")
        val addressIndex = it.getColumnIndexOrThrow("address")
        val bodyIndex = it.getColumnIndexOrThrow("body")
        val dateIndex = it.getColumnIndexOrThrow("date")

        while (it.moveToNext()) {
          val message = Arguments.createMap()
          message.putString("id", it.getString(idIndex))
          message.putString("address", it.getString(addressIndex) ?: "")
          message.putString("body", it.getString(bodyIndex) ?: "")
          message.putDouble("date", it.getLong(dateIndex).toDouble())
          messages.pushMap(message)
        }
      }

      promise.resolve(messages)
    } catch (exception: Exception) {
      promise.reject("SMS_QUERY_FAILED", "Could not read SMS inbox", exception)
    }
  }
}
