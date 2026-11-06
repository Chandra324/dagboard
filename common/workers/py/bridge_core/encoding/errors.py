"""The exceptions the encoder raises, and the text of the one that undecoded text gives."""


class CannotConvertObject(Exception):
    pass


class UnexpectedObjectType(Exception):
    pass


class CannotConvertValue(Exception):
    pass


class InconsistentDataType(Exception):
    def __init__(self, value, data_type):
        super(InconsistentDataType, self).__init__(
            "%s != %s" % (type(value), data_type)
        )


# Text decoded with errors="surrogateescape", as pandas' encoding_errors and open's errors
# allow, keeps the bytes that aren't UTF-8 as lone surrogates, which a protobuf string can't hold
UNDECODED_TEXT = (
    "it holds text with bytes that aren't UTF-8, as a file read in the wrong encoding gives: "
    "read the file with its encoding, such as encoding='latin-1'"
)
