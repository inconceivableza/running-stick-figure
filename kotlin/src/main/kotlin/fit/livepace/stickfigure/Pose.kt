package fit.livepace.stickfigure

const val NEAR = 0
const val FAR = 1

/**
 * Level 1: the bend of each joint in degrees, 0 = standing straight with the arms hanging. A sided joint is
 * an array [near, far].
 *
 * lean: trunk forward of upright. neck: head forward of the trunk's line. lift: how far the lowest foot
 * is off the ground, square to it, in standing heights. shoulder: upper arm forward of the trunk's line. elbow: forearm
 * bent up from the upper arm. hip: thigh forward of the trunk's line. knee: shank bent back from the thigh.
 * ankle: toes raised from square to the shank.
 */
class Pose(
    var lean: Double = 0.0,
    var neck: Double = 0.0,
    var lift: Double = 0.0,
    val shoulder: DoubleArray = DoubleArray(2),
    val elbow: DoubleArray = DoubleArray(2),
    val hip: DoubleArray = DoubleArray(2),
    val knee: DoubleArray = DoubleArray(2),
    val ankle: DoubleArray = DoubleArray(2),
) {
    fun copy(): Pose = Pose(lean, neck, lift, shoulder.copyOf(), elbow.copyOf(), hip.copyOf(), knee.copyOf(), ankle.copyOf())

    companion object {
        fun standing(): Pose = Pose()
    }
}

/** A pose's parameter, for a screen that sets it by hand: the range a control should offer. */
data class JointInfo(val key: String, val name: String, val sided: Boolean, val min: Double, val max: Double, val unit: String)

val JOINTS: List<JointInfo> = listOf(
    JointInfo("ankle", "Ankle", true, -50.0, 45.0, "degrees"),
    JointInfo("knee", "Knee", true, 0.0, 150.0, "degrees"),
    JointInfo("hip", "Hip", true, -45.0, 110.0, "degrees"),
    JointInfo("neck", "Neck", false, -30.0, 30.0, "degrees"),
    JointInfo("shoulder", "Shoulder", true, -90.0, 90.0, "degrees"),
    JointInfo("elbow", "Elbow", true, 0.0, 150.0, "degrees"),
    JointInfo("lean", "Lean", false, -10.0, 30.0, "degrees"),
    JointInfo("lift", "Lift", false, 0.0, 0.15, "heights"),
)
