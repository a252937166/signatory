// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {KeyStore} from "./KeyStore.sol";

/// @notice The part of an EIP-3009 token (tUSD8 is Circle FiatToken v2.2) this account reads.
interface IEIP3009Token {
    // solhint-disable-next-line func-name-mixedcase
    function DOMAIN_SEPARATOR() external view returns (bytes32);
}

/// @title SignatoryAccount
/// @notice A business payment account with no ECDSA owner. Its spending authority is an
///         ML-DSA-65 (FIPS 204) key, checked on-chain.
///
/// @dev The account is a signer, not a spender. It has no function that moves tokens by itself.
///      tUSD8 is FiatToken v2.2, so its signed-transfer functions (EIP-3009) and `permit` ask a
///      contract signer for approval through ERC-1271. This account answers that question under
///      post-quantum rules, in three ways:
///
///      1. Inline. The signature is one ML-DSA-65 signature over the digest the token presents
///         (wrapped in this account's EIP-712 domain). One payment, about 3.7M gas of verification.
///      2. Payment run. One ML-DSA-65 signature approves the Merkle root of many payment lines
///         (`approveRun`). Each line is an ordinary EIP-3009 authorization and later settles with
///         a Merkle proof instead of a signature: no further post-quantum check, no storage write.
///      3. Pinned. Apps that only take a 65-byte `(v, r, s)` signature (the starter kit's
///         `Checkout.payWithAuthorization`) cannot carry a proof. `pin` records that a digest
///         belongs to an approved run, after which any 65-byte value passes for that digest.
///
///      Stopping is cheaper than paying: the optional `brake` is an ordinary key that can stop a
///      line, stop a run or freeze the account, and can do nothing else. If that key is ever
///      forged, the worst outcome is that payments stop.
///
///      The verifier is called with `publicKey ‖ signature ‖ message`, the calling convention
///      proposed for the ML-DSA precompile (EIP-8355). A chain that ships the precompile can
///      point a new implementation at it without changing anything else.
contract SignatoryAccount {
    // ------------------------------------------------------------------ types

    /// @notice One payment in a run: an EIP-3009 authorization drawn on this account.
    struct Line {
        address to; // payee, or a contract that pulls the money (Checkout)
        uint256 value; // token units
        uint64 validAfter; // the token refuses the payment before this time
        uint64 validBefore; // the token refuses the payment from this time on
        bytes32 nonce; // EIP-3009 nonce; the token allows each nonce once
        bool pull; // false: TransferWithAuthorization. true: ReceiveWithAuthorization (payee submits)
        bytes32 ref; // reference for the books: an invoice number, or the Checkout order id
    }

    struct Run {
        address token; // token the lines are drawn on
        uint64 approvedAt; // 0 means this root was never approved
        uint32 keyEpoch; // key generation that approved it; a rotation voids older runs
        uint64 notAfter; // no line settles after this time
        uint32 lines;
        bool stopped;
        address releaser; // if set, each line also needs this key's release signature
        uint64 approvedBlock;
        uint256 total; // sum of line values, computed here from the lines
    }

    struct Call {
        address to;
        uint256 value;
        bytes data;
    }

    /// @dev Everything the key signs when it approves a run.
    struct RunTerms {
        address token;
        bytes32 root;
        bytes32 refs;
        uint256 total;
        uint256 lines;
        uint64 notAfter;
        address releaser;
        bytes32 memo;
    }

    // -------------------------------------------------------------- constants

    uint256 public constant PUBLIC_KEY_LENGTH = 1952;
    uint256 public constant SIGNATURE_LENGTH = 3309;
    /// @dev Keeps `approveRun` far below Aevum's per-batch Keccak budget.
    uint256 public constant MAX_LINES = 256;

    bytes4 internal constant ERC1271_VALID = 0x1626ba7e;
    bytes4 internal constant ERC1271_INVALID = 0xffffffff;

    /// @dev First byte of an ERC-1271 signature blob that is not a 65-byte legacy value.
    bytes1 internal constant KIND_INLINE = 0x01;
    bytes1 internal constant KIND_RUN = 0x02;

    bytes32 internal constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 internal constant NAME_HASH = keccak256("Signatory Account");
    bytes32 internal constant VERSION_HASH = keccak256("1");

    bytes32 public constant AUTHORIZE_TYPEHASH = keccak256("Authorize(bytes32 digest)");
    bytes32 public constant RUN_TYPEHASH = keccak256(
        "PaymentRun(address token,bytes32 root,bytes32 refs,uint256 total,uint256 lines,uint64 notAfter,address releaser,bytes32 memo)"
    );
    bytes32 public constant RELEASE_TYPEHASH = keccak256("Release(bytes32 digest)");
    bytes32 public constant STOP_LINE_TYPEHASH = keccak256("StopLine(bytes32 digest)");
    bytes32 public constant STOP_RUN_TYPEHASH = keccak256("StopRun(bytes32 root)");
    bytes32 public constant FREEZE_TYPEHASH = keccak256("Freeze(uint256 epoch)");
    bytes32 public constant UNFREEZE_TYPEHASH = keccak256("Unfreeze(uint256 epoch)");
    bytes32 public constant ROTATE_TYPEHASH = keccak256("RotateKey(bytes32 newKeyHash,uint256 epoch)");
    bytes32 public constant SET_BRAKE_TYPEHASH = keccak256("SetBrake(address brake,uint256 nonce)");
    bytes32 public constant CALL_TYPEHASH = keccak256("Call(address to,uint256 value,bytes data)");
    bytes32 public constant EXECUTE_TYPEHASH = keccak256(
        "Execute(Call[] calls,uint256 nonce,uint256 deadline)Call(address to,uint256 value,bytes data)"
    );

    // EIP-3009 type hashes, as used by FiatToken v2.2.
    bytes32 internal constant TRANSFER_WITH_AUTHORIZATION_TYPEHASH = keccak256(
        "TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
    );
    bytes32 internal constant RECEIVE_WITH_AUTHORIZATION_TYPEHASH = keccak256(
        "ReceiveWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
    );

    /// @notice ML-DSA-65 verifier. Input `pk ‖ sig ‖ message`, output the word 1 if valid.
    address public immutable VERIFIER;

    // ---------------------------------------------------------------- storage

    /// @notice Data contract holding the current ML-DSA-65 public key.
    address public keyPointer;
    /// @notice Bumped on every key rotation.
    uint32 public keyEpoch;
    /// @notice While set, the account approves nothing.
    bool public frozen;
    /// @notice Number of unfreezes so far. Signed into Freeze/Unfreeze so they cannot be replayed.
    uint32 public freezeEpoch;
    /// @notice keccak256 of the current public key.
    bytes32 public keyHash;
    /// @notice Optional ordinary key that can only stop payments. Zero disables it.
    address public brake;
    /// @notice Nonce for `execute` and `setBrake`.
    uint256 public nonce;

    mapping(bytes32 root => Run) public runs;
    bytes32[] public runRoots;
    /// @notice Digest to the run it was pinned from (for 65-byte signature callers).
    mapping(bytes32 digest => bytes32 root) public pinned;
    /// @notice Stop-payment on a single authorization digest.
    mapping(bytes32 digest => bool) public stopped;

    // ----------------------------------------------------------------- events

    event Initialized(bytes32 indexed keyHash, address keyPointer, address brake);
    event RunApproved(
        bytes32 indexed root,
        address indexed token,
        uint256 total,
        uint256 lines,
        uint64 notAfter,
        address releaser,
        bytes32 memo
    );
    event LineAuthorized(
        bytes32 indexed root,
        uint256 indexed index,
        address indexed to,
        uint256 value,
        uint64 validAfter,
        uint64 validBefore,
        bytes32 nonce,
        bool pull,
        bytes32 ref,
        bytes32 digest
    );
    event LinePinned(bytes32 indexed root, bytes32 indexed digest);
    event LineStopped(bytes32 indexed digest);
    event RunStopped(bytes32 indexed root);
    event Frozen(uint256 epoch);
    event Unfrozen(uint256 epoch);
    event KeyRotated(
        bytes32 indexed previousKeyHash, bytes32 indexed newKeyHash, address keyPointer, uint256 epoch
    );
    event Executed(uint256 indexed nonce, uint256 calls);
    event BrakeChanged(address indexed previousBrake, address indexed newBrake);

    // ----------------------------------------------------------------- errors

    error AlreadyInitialized();
    error InvalidKeyPointer();
    error InvalidSignature();
    error NotAuthorized();
    error AccountFrozen();
    error NotFrozen();
    error EmptyRun();
    error TooManyLines(uint256 lines);
    error RunAlreadyApproved(bytes32 root);
    error RunNotLive(bytes32 root);
    error RunExpiryInPast();
    error NotInRun(bytes32 digest);
    error ReleaseRequired();
    error Expired();
    error CallFailed(uint256 index);

    // ------------------------------------------------------------------ setup

    constructor(address verifier) {
        VERIFIER = verifier;
        // The implementation is only ever used through clones.
        keyPointer = address(0xdead);
    }

    /// @notice Called once by the factory, in the transaction that creates the clone.
    /// @dev The key hash is computed from the stored key, so it cannot disagree with it.
    function initialize(address keyPointer_, address brake_) external {
        if (keyPointer != address(0)) revert AlreadyInitialized();
        if (keyPointer_.code.length != PUBLIC_KEY_LENGTH + 1) revert InvalidKeyPointer();
        bytes32 keyHash_ = keccak256(KeyStore.read(keyPointer_));
        keyPointer = keyPointer_;
        keyHash = keyHash_;
        brake = brake_;
        emit Initialized(keyHash_, keyPointer_, brake_);
    }

    receive() external payable {}

    // --------------------------------------------------------------- ERC-1271

    /// @notice ERC-1271. tUSD8 calls this from `transferWithAuthorization`,
    ///         `receiveWithAuthorization`, `cancelAuthorization` and `permit`.
    /// @param hash The digest the caller wants approved (for tUSD8, its own EIP-712 digest).
    /// @param signature One of:
    ///        `0x01 ‖ ML-DSA-65 signature` over `authorizeDigest(hash)`;
    ///        `0x02 ‖ abi.encode(root, proof, releaserSignature)` for a line of an approved run;
    ///        any 65 bytes, if `hash` was pinned from an approved run.
    function isValidSignature(bytes32 hash, bytes calldata signature) external view returns (bytes4) {
        if (frozen || stopped[hash]) return ERC1271_INVALID;

        if (signature.length == 65) {
            bytes32 pinnedRoot = pinned[hash];
            return pinnedRoot != bytes32(0) && runLive(pinnedRoot) ? ERC1271_VALID : ERC1271_INVALID;
        }
        if (signature.length == 0) return ERC1271_INVALID;

        bytes1 kind = signature[0];
        if (kind == KIND_INLINE) {
            return _verify(authorizeDigest(hash), signature[1:]) ? ERC1271_VALID : ERC1271_INVALID;
        }
        if (kind == KIND_RUN) {
            (bytes32 root, bytes32[] memory proof, bytes memory releaserSignature) =
                abi.decode(signature[1:], (bytes32, bytes32[], bytes));
            if (!runLive(root)) return ERC1271_INVALID;
            if (!MerkleProof.verify(proof, root, _leaf(hash))) return ERC1271_INVALID;
            if (!_released(runs[root].releaser, hash, releaserSignature)) return ERC1271_INVALID;
            return ERC1271_VALID;
        }
        return ERC1271_INVALID;
    }

    // ------------------------------------------------------------ payment runs

    /// @notice Approves a batch of payments with one ML-DSA-65 signature. Anyone may submit it.
    /// @dev The contract rebuilds every line's token digest, the Merkle root, the total and the
    ///      hash of the references from `lines`, so what was signed is exactly what the events
    ///      show. Nothing moves here: each line settles later through the token's own EIP-3009
    ///      function. The events carry everything needed to settle a line, so a payee, or a
    ///      second device holding the same key, needs no data from anyone.
    /// @param token EIP-3009 token the lines are drawn on (tUSD8).
    /// @param notAfter No line settles after this time, whatever its own window says.
    /// @param releaser If non-zero, each line also needs a `Release` signature from this key.
    /// @param memo Free reference for the run, e.g. "November suppliers".
    /// @param signature ML-DSA-65 signature over `runDigest(...)`.
    function approveRun(
        address token,
        Line[] calldata lines,
        uint64 notAfter,
        address releaser,
        bytes32 memo,
        bytes calldata signature
    ) external returns (bytes32 root) {
        if (frozen) revert AccountFrozen();
        if (lines.length == 0) revert EmptyRun();
        if (lines.length > MAX_LINES) revert TooManyLines(lines.length);
        if (notAfter <= block.timestamp) revert RunExpiryInPast();

        RunTerms memory terms;
        terms.token = token;
        terms.lines = lines.length;
        terms.notAfter = notAfter;
        terms.releaser = releaser;
        terms.memo = memo;
        bytes32[] memory digests;
        (digests, terms.refs, terms.total) = _digests(token, lines);
        root = _merkleRoot(digests);
        terms.root = root;

        if (runs[root].approvedAt != 0) revert RunAlreadyApproved(root);
        // The brake may stop a root it has seen before anyone submits the approval.
        if (runs[root].stopped) revert RunNotLive(root);
        if (!_verify(_typed(_runStructHash(terms)), signature)) revert InvalidSignature();

        _recordRun(terms);
        for (uint256 i = 0; i < lines.length; ++i) {
            _emitLine(root, i, lines[i], digests[i]);
        }
    }

    /// @notice Records that `digest` is a line of an approved run, so that apps limited to
    ///         65-byte signatures can settle it. Anyone may call; it grants nothing new.
    function pin(bytes32 root, bytes32 digest, bytes32[] calldata proof, bytes calldata releaserSignature)
        external
    {
        if (frozen) revert AccountFrozen();
        if (!runLive(root)) revert RunNotLive(root);
        if (!MerkleProof.verifyCalldata(proof, root, _leaf(digest))) revert NotInRun(digest);
        if (!_released(runs[root].releaser, digest, releaserSignature)) revert ReleaseRequired();
        pinned[digest] = root;
        emit LinePinned(root, digest);
    }

    /// @notice True while lines of `root` may settle.
    function runLive(bytes32 root) public view returns (bool) {
        Run storage run = runs[root];
        return
            run.approvedAt != 0 && !run.stopped && run.keyEpoch == keyEpoch && block.timestamp <= run.notAfter;
    }

    function runCount() external view returns (uint256) {
        return runRoots.length;
    }

    // ------------------------------------------------------------------ stops

    /// @notice Stop-payment on one authorization (a run line, or an inline payment not yet settled).
    /// @param authorization Empty if the brake calls directly; otherwise the brake's 65-byte
    ///        signature or an ML-DSA-65 signature over `StopLine(digest)`.
    function stopLine(bytes32 digest, bytes calldata authorization) external {
        _requireBrakeOrKey(keccak256(abi.encode(STOP_LINE_TYPEHASH, digest)), authorization);
        stopped[digest] = true;
        emit LineStopped(digest);
    }

    /// @notice Stops every line of a run that has not settled yet.
    function stopRun(bytes32 root, bytes calldata authorization) external {
        _requireBrakeOrKey(keccak256(abi.encode(STOP_RUN_TYPEHASH, root)), authorization);
        runs[root].stopped = true;
        emit RunStopped(root);
    }

    /// @notice Freezes the account: nothing is approved until the ML-DSA-65 key unfreezes it.
    function freeze(bytes calldata authorization) external {
        _requireBrakeOrKey(keccak256(abi.encode(FREEZE_TYPEHASH, uint256(freezeEpoch))), authorization);
        frozen = true;
        emit Frozen(freezeEpoch);
    }

    /// @notice Only the ML-DSA-65 key can lift a freeze.
    function unfreeze(bytes calldata signature) external {
        if (!frozen) revert NotFrozen();
        uint256 epoch = freezeEpoch;
        if (!_verify(_typed(keccak256(abi.encode(UNFREEZE_TYPEHASH, epoch))), signature)) {
            revert InvalidSignature();
        }
        frozen = false;
        freezeEpoch = uint32(epoch + 1);
        emit Unfrozen(epoch);
    }

    // ------------------------------------------------------------- key & calls

    /// @notice Replaces the ML-DSA-65 key. Signed by the old key and, to prove the new key can
    ///         actually sign for this account, by the new key over the same digest.
    /// @dev Voids every run approved under the old key.
    function rotateKey(bytes calldata newKey, bytes calldata oldSignature, bytes calldata newSignature)
        external
    {
        bytes32 newKeyHash = keccak256(newKey);
        bytes32 previousKeyHash = keyHash;
        uint256 epoch = keyEpoch;
        bytes32 digest = _typed(keccak256(abi.encode(ROTATE_TYPEHASH, newKeyHash, epoch)));
        if (!_verify(digest, oldSignature)) revert InvalidSignature();

        address pointer = KeyStore.write(newKey);
        keyPointer = pointer;
        keyHash = newKeyHash;
        keyEpoch = uint32(epoch + 1);
        if (!_verify(digest, newSignature)) revert InvalidSignature();

        emit KeyRotated(previousKeyHash, newKeyHash, pointer, epoch + 1);
    }

    /// @notice Replaces or removes the brake. Only the ML-DSA-65 key can, and it works while
    ///         frozen: a brake key that fell into the wrong hands can stall the account, and
    ///         this is how the owner takes that ability away.
    function setBrake(address newBrake, bytes calldata signature) external {
        uint256 currentNonce = nonce;
        if (!_verify(_typed(keccak256(abi.encode(SET_BRAKE_TYPEHASH, newBrake, currentNonce))), signature)) {
            revert InvalidSignature();
        }
        nonce = currentNonce + 1;
        emit BrakeChanged(brake, newBrake);
        brake = newBrake;
    }

    /// @notice Arbitrary calls from the account, each batch signed by the ML-DSA-65 key.
    ///         For everything EIP-3009 does not cover: other tokens, allowances, recovery.
    function execute(Call[] calldata calls, uint256 deadline, bytes calldata signature)
        external
        returns (bytes[] memory results)
    {
        if (frozen) revert AccountFrozen();
        if (block.timestamp > deadline) revert Expired();
        uint256 currentNonce = nonce;
        if (!_verify(executeDigest(calls, currentNonce, deadline), signature)) revert InvalidSignature();
        nonce = currentNonce + 1;

        results = new bytes[](calls.length);
        for (uint256 i = 0; i < calls.length; ++i) {
            (bool ok, bytes memory result) = calls[i].to.call{value: calls[i].value}(calls[i].data);
            if (!ok) {
                if (result.length == 0) revert CallFailed(i);
                assembly ("memory-safe") {
                    revert(add(result, 0x20), mload(result))
                }
            }
            results[i] = result;
        }
        emit Executed(currentNonce, calls.length);
    }

    // ------------------------------------------------------------------ views

    /// @notice The current ML-DSA-65 public key (1,952 bytes).
    function publicKey() external view returns (bytes memory) {
        return KeyStore.read(keyPointer);
    }

    /// @notice This account's EIP-712 domain separator.
    function domainSeparator() public view returns (bytes32) {
        return keccak256(abi.encode(DOMAIN_TYPEHASH, NAME_HASH, VERSION_HASH, block.chainid, address(this)));
    }

    /// @notice What the ML-DSA-65 key signs to approve `hash` inline (ERC-1271 kind 0x01).
    function authorizeDigest(bytes32 hash) public view returns (bytes32) {
        return _typed(keccak256(abi.encode(AUTHORIZE_TYPEHASH, hash)));
    }

    /// @notice What the ML-DSA-65 key signs to approve a run.
    /// @param refs keccak256 of the lines' references, concatenated in line order.
    function runDigest(
        address token,
        bytes32 root,
        bytes32 refs,
        uint256 total,
        uint256 lines,
        uint64 notAfter,
        address releaser,
        bytes32 memo
    ) public view returns (bytes32) {
        return _typed(
            _runStructHash(
                RunTerms({
                    token: token,
                    root: root,
                    refs: refs,
                    total: total,
                    lines: lines,
                    notAfter: notAfter,
                    releaser: releaser,
                    memo: memo
                })
            )
        );
    }

    /// @notice What the ML-DSA-65 key signs for `execute`.
    function executeDigest(Call[] calldata calls, uint256 nonce_, uint256 deadline)
        public
        view
        returns (bytes32)
    {
        bytes32[] memory hashes = new bytes32[](calls.length);
        for (uint256 i = 0; i < calls.length; ++i) {
            hashes[i] =
                keccak256(abi.encode(CALL_TYPEHASH, calls[i].to, calls[i].value, keccak256(calls[i].data)));
        }
        return _typed(
            keccak256(abi.encode(EXECUTE_TYPEHASH, keccak256(abi.encodePacked(hashes)), nonce_, deadline))
        );
    }

    /// @notice The EIP-3009 digest `token` will present for `line` drawn on this account.
    function lineDigest(address token, Line calldata line) external view returns (bytes32) {
        return _lineDigest(IEIP3009Token(token).DOMAIN_SEPARATOR(), line);
    }

    /// @notice Checks an ML-DSA-65 signature by this account's key over a 32-byte message.
    function verify(bytes32 message, bytes calldata signature) external view returns (bool) {
        return _verify(message, signature);
    }

    // -------------------------------------------------------------- internals

    function _typed(bytes32 structHash) private view returns (bytes32) {
        return keccak256(abi.encodePacked(hex"1901", domainSeparator(), structHash));
    }

    function _leaf(bytes32 digest) private pure returns (bytes32) {
        return keccak256(abi.encode(digest));
    }

    function _lineDigest(bytes32 tokenDomain, Line calldata line) private view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                line.pull ? RECEIVE_WITH_AUTHORIZATION_TYPEHASH : TRANSFER_WITH_AUTHORIZATION_TYPEHASH,
                address(this),
                line.to,
                line.value,
                uint256(line.validAfter),
                uint256(line.validBefore),
                line.nonce
            )
        );
        return keccak256(abi.encodePacked(hex"1901", tokenDomain, structHash));
    }

    function _digests(address token, Line[] calldata lines)
        private
        view
        returns (bytes32[] memory digests, bytes32 refs, uint256 total)
    {
        bytes32 tokenDomain = IEIP3009Token(token).DOMAIN_SEPARATOR();
        digests = new bytes32[](lines.length);
        bytes32[] memory references = new bytes32[](lines.length);
        for (uint256 i = 0; i < lines.length; ++i) {
            digests[i] = _lineDigest(tokenDomain, lines[i]);
            references[i] = lines[i].ref;
            total += lines[i].value;
        }
        refs = keccak256(abi.encodePacked(references));
    }

    function _runStructHash(RunTerms memory terms) private pure returns (bytes32) {
        return keccak256(
            abi.encode(
                RUN_TYPEHASH,
                terms.token,
                terms.root,
                terms.refs,
                terms.total,
                terms.lines,
                terms.notAfter,
                terms.releaser,
                terms.memo
            )
        );
    }

    function _recordRun(RunTerms memory terms) private {
        runs[terms.root] = Run({
            token: terms.token,
            approvedAt: uint64(block.timestamp),
            keyEpoch: keyEpoch,
            notAfter: terms.notAfter,
            lines: uint32(terms.lines),
            stopped: false,
            releaser: terms.releaser,
            approvedBlock: uint64(block.number),
            total: terms.total
        });
        runRoots.push(terms.root);
        emit RunApproved(
            terms.root, terms.token, terms.total, terms.lines, terms.notAfter, terms.releaser, terms.memo
        );
    }

    function _emitLine(bytes32 root, uint256 index, Line calldata line, bytes32 digest) private {
        emit LineAuthorized(
            root,
            index,
            line.to,
            line.value,
            line.validAfter,
            line.validBefore,
            line.nonce,
            line.pull,
            line.ref,
            digest
        );
    }

    /// @dev Leaves in line order, sorted-pair hashing, an odd node moves up unchanged.
    ///      Proofs verify with OpenZeppelin's MerkleProof.
    function _merkleRoot(bytes32[] memory digests) private pure returns (bytes32) {
        uint256 n = digests.length;
        bytes32[] memory nodes = new bytes32[](n);
        for (uint256 i = 0; i < n; ++i) {
            nodes[i] = _leaf(digests[i]);
        }
        while (n > 1) {
            uint256 half = n / 2;
            for (uint256 i = 0; i < half; ++i) {
                bytes32 a = nodes[2 * i];
                bytes32 b = nodes[2 * i + 1];
                nodes[i] = a < b ? keccak256(abi.encode(a, b)) : keccak256(abi.encode(b, a));
            }
            if (n % 2 == 1) {
                nodes[half] = nodes[n - 1];
                n = half + 1;
            } else {
                n = half;
            }
        }
        return nodes[0];
    }

    function _released(address releaser, bytes32 digest, bytes memory signature) private view returns (bool) {
        if (releaser == address(0)) return true;
        (address recovered, ECDSA.RecoverError err,) =
            ECDSA.tryRecover(_typed(keccak256(abi.encode(RELEASE_TYPEHASH, digest))), signature);
        return err == ECDSA.RecoverError.NoError && recovered == releaser;
    }

    function _requireBrakeOrKey(bytes32 structHash, bytes calldata authorization) private view {
        address brake_ = brake;
        if (brake_ != address(0) && msg.sender == brake_) return;
        bytes32 digest = _typed(structHash);
        if (authorization.length == 65) {
            (address recovered, ECDSA.RecoverError err,) = ECDSA.tryRecover(digest, authorization);
            if (err != ECDSA.RecoverError.NoError || brake_ == address(0) || recovered != brake_) {
                revert NotAuthorized();
            }
            return;
        }
        if (!_verify(digest, authorization)) revert NotAuthorized();
    }

    /// @dev Calls the verifier with `publicKey ‖ signature ‖ message`. The key comes from the
    ///      pointer's code, the signature straight from calldata. A failed or short call is "no".
    function _verify(bytes32 message, bytes calldata signature) private view returns (bool ok) {
        if (signature.length != SIGNATURE_LENGTH) return false;
        address pointer = keyPointer;
        address verifier = VERIFIER;
        assembly ("memory-safe") {
            let buffer := mload(0x40)
            extcodecopy(pointer, buffer, 1, 1952)
            calldatacopy(add(buffer, 1952), signature.offset, 3309)
            mstore(add(buffer, 5261), message)
            mstore(0x00, 0)
            let success := staticcall(gas(), verifier, buffer, 5293, 0x00, 0x20)
            ok := and(success, and(eq(returndatasize(), 0x20), eq(mload(0x00), 1)))
        }
    }
}
