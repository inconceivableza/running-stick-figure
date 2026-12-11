package fit.livepace.stickfigure

/**
 * Segment lengths on any common scale (the presets use percent of the height). The head is given by its
 * height (diameter). Head, neck, trunk, thigh and shank together make the standing height.
 */
data class Proportions(
    val head: Double,
    val neck: Double,
    val upperArm: Double,
    val forearm: Double,
    val trunk: Double,
    val thigh: Double,
    val shank: Double,
    val foot: Double,
)

data class ProportionPreset(val id: String, val name: String, val note: String, val proportions: Proportions)

val PROPORTION_PRESETS: List<ProportionPreset> = listOf(
    ProportionPreset("standard", "Standard", "About seven heads tall, legs half the height.",
        Proportions(17.0, 3.5, 17.0, 17.5, 30.0, 24.5, 24.5, 11.5)),
    ProportionPreset("athletic", "Athletic", "A small head, long legs and a longer reach: a runner's build.",
        Proportions(14.0, 4.0, 18.0, 17.0, 29.0, 26.5, 27.0, 11.0)),
    ProportionPreset("classical", "Eight heads", "The classical figure drawing canon: a head an eighth of the height.",
        Proportions(12.5, 3.0, 19.0, 16.0, 31.0, 25.0, 25.0, 13.0)),
    ProportionPreset("icon", "Icon", "A large head and short limbs, so the figure reads at text size.",
        Proportions(26.0, 2.0, 15.0, 15.0, 27.0, 22.0, 22.0, 13.0)),
    ProportionPreset("human", "Human", "A longer neck and long arms, the hands reaching to mid-thigh.",
        Proportions(18.5, 5.0, 20.0, 19.5, 29.5, 24.5, 24.5, 10.5)),
)

fun proportionPreset(id: String): ProportionPreset? = PROPORTION_PRESETS.firstOrNull { it.id == id }

val STANDARD_PROPORTIONS: Proportions = PROPORTION_PRESETS[0].proportions

/** Segment lengths as fractions of the standing height. */
data class Body(
    val thigh: Double,
    val shank: Double,
    val foot: Double,
    val trunk: Double,
    val neck: Double,
    val headRadius: Double,
    val upperArm: Double,
    val forearm: Double,
) {
    companion object {
        fun fromProportions(p: Proportions): Body {
            val height = p.head + p.neck + p.trunk + p.thigh + p.shank
            val k = if (height > 0) 1 / height else 1.0
            return Body(p.thigh * k, p.shank * k, p.foot * k, p.trunk * k, p.neck * k, p.head * k / 2, p.upperArm * k, p.forearm * k)
        }
    }
}

val DEFAULT_BODY: Body = Body.fromProportions(STANDARD_PROPORTIONS)
