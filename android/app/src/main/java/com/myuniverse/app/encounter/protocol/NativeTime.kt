package com.myuniverse.app.encounter.protocol

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

object NativeTime {
    private fun formatter() = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
    fun format(epochMillis: Long): String = formatter().format(Date(epochMillis))
    fun parse(value: String): Long = formatter().parse(value)?.time ?: throw IllegalArgumentException("invalid_time")
}
