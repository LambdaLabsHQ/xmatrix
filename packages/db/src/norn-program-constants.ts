/** Why a program whose block left its Page stopped (or drains in-flight work before stopping): what its ledger ends with, and what lets the block bring it back. */
export const NORN_REMOVED_FROM_PAGE = "Removed from its page";
/** Why a program whose author left the Space stopped: ends the entire program and cancels open requests. */
export const NORN_AUTHORITY_LEFT_SPACE = "The program's author left the Space";
/** A delivery message of a program whose authority is this user: xMatrix's own message that may start a Run. */
export const NORN_DELIVERY_SOURCE_SQL = `EXISTS (SELECT 1 FROM data.norn_requests request
    JOIN data.norn_programs program ON program.space_id=request.space_id AND program.program_id=request.program_id
    WHERE request.space_id=$1 AND request.channel_id=$2 AND request.delivery_message_id=$3
      AND request.settled_at IS NULL AND program.authority_user_id=$4)`;
