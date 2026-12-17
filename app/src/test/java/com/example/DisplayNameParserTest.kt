package com.example

import com.example.ui.util.DisplayNameParser
import org.junit.Assert.assertEquals
import org.junit.Test

class DisplayNameParserTest {

    @Test
    fun parenthesizedPreferredName_isPreferredOverLegalAndSurname() {
        assertEquals("Jeffrey", DisplayNameParser.extractGreetingName("Ho, Yue Dung (Jeffrey)"))
        assertEquals("Jeffrey", DisplayNameParser.extractGreetingName("Ho, Yue Dung (Jeffrey) (HKAA)"))
        assertEquals("Jeffrey", DisplayNameParser.extractGreetingName("Ho, Yue Dung（Jeffrey）"))
        assertEquals("Jeffrey", DisplayNameParser.extractGreetingName("Yue Dung Ho (Jeffrey Ho)"))
    }

    @Test
    fun normalFirstLast_returnsFirstName() {
        assertEquals("Jeffrey", DisplayNameParser.extractGreetingName("Jeffrey Ho"))
        assertEquals("Jeffrey", DisplayNameParser.extractGreetingName("  Jeffrey  "))
    }

    @Test
    fun missingPreferredName_fallsBackToGivenNameNeverSurname() {
        assertEquals("Yue", DisplayNameParser.extractGreetingName("Ho, Yue Dung"))
        assertEquals("Yue", DisplayNameParser.extractGreetingName("Ho, Yue Dung (HKAA)"))
        assertEquals("Yue", DisplayNameParser.extractGreetingName("Ho, Yue Dung (Grade 10)"))
        assertEquals("Yue", DisplayNameParser.extractGreetingName("Ho, Yue Dung (Student)"))
        assertEquals("", DisplayNameParser.extractGreetingName(""))
        assertEquals("", DisplayNameParser.extractGreetingName("   "))
    }

    @Test
    fun resolveGreetingName_respectsUserSetPreferredAndDisplayNames() {
        assertEquals(
            "Jeff",
            DisplayNameParser.resolveGreetingName(
                preferredName = "Jeff",
                displayName = "Ho, Yue Dung (Jeffrey)",
                studentName = "Ho, Yue Dung (Jeffrey)"
            )
        )
        assertEquals(
            "Jeffrey",
            DisplayNameParser.resolveGreetingName(
                displayName = "Jeffrey Ho",
                studentName = "Ho, Yue Dung"
            )
        )
        assertEquals(
            "Jeffrey",
            DisplayNameParser.resolveGreetingName(
                displayName = "Ho, Yue Dung",
                studentName = "Ho, Yue Dung (Jeffrey)"
            )
        )
        assertEquals(
            "Jeffrey",
            DisplayNameParser.resolveGreetingName(
                displayName = "DueToday Student",
                studentName = "Ho, Yue Dung (Jeffrey)"
            )
        )
        assertEquals(
            "Yue",
            DisplayNameParser.resolveGreetingName(
                displayName = "",
                studentName = "Ho, Yue Dung"
            )
        )
    }

    @Test
    fun extractDisplayInitial_usesPreferredNameInitial() {
        assertEquals(
            "J",
            DisplayNameParser.extractDisplayInitial(
                displayName = "Ho, Yue Dung (Jeffrey)",
                email = "jeffreythepie@gmail.com"
            )
        )
        assertEquals(
            "Y",
            DisplayNameParser.extractDisplayInitial(
                studentName = "Ho, Yue Dung",
                email = "student@example.com"
            )
        )
    }
}
