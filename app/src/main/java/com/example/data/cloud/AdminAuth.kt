package com.example.data.cloud

import java.util.Locale

val ADMIN_EMAILS = setOf("jeffreythepie@gmail.com", "jeffrey.ho@hkaa.edu.hk")

fun isConfiguredAdminEmailCandidate(email: String?): Boolean {
    val normalized = email?.trim()?.lowercase(Locale.US).orEmpty()
    return normalized in ADMIN_EMAILS
}

fun isVerifiedAdminEmail(email: String?, isEmailVerified: Boolean = false): Boolean {
    if (!isEmailVerified) return false
    return isConfiguredAdminEmailCandidate(email)
}
